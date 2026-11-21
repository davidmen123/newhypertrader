import { z } from "zod";
import { sql } from "drizzle-orm";
import { ownerProcedure, router } from "../_core/trpc.js";
import { getDb } from "../db.js";
import {
  getOkxOverview,
  okxAccountKey,
  okxConfigured,
  okxGet,
  type OkxRow,
} from "../okx.js";

async function storage() {
  const db = await getDb();
  if (!db) throw new Error("需要配置数据库以保存欧易历史数据");
  await db.execute(sql`CREATE TABLE IF NOT EXISTS okx_records (
    account text NOT NULL, kind text NOT NULL, id text NOT NULL,
    ts bigint NOT NULL, payload jsonb NOT NULL,
    PRIMARY KEY(account, kind, id))`);
  return db;
}
async function save(
  kind: string,
  rows: { id: string; ts: number; payload: unknown }[]
) {
  const db = await storage();
  const account = okxAccountKey();
  for (const row of rows) {
    if (!row.id || !Number.isFinite(row.ts) || row.ts <= 0)
      throw new Error("欧易记录格式错误");
    await db.execute(sql`INSERT INTO okx_records(account,kind,id,ts,payload)
      VALUES(${account},${kind},${row.id},${row.ts},${JSON.stringify(row.payload)}::jsonb)
      ON CONFLICT(account,kind,id) DO UPDATE SET payload=excluded.payload, ts=excluded.ts`);
  }
}
export async function snapshotOkx() {
  const overview = await getOkxOverview();
  const ts = Number(overview.valuation.ts);
  await save("equity", [
    { id: String(Math.floor(ts / 3600000)), ts, payload: overview.valuation },
  ]);
  return overview;
}
export const okxRouter = router({
  status: ownerProcedure.query(() => ({ configured: okxConfigured() })),
  overview: ownerProcedure.query(getOkxOverview),
  snapshot: ownerProcedure.mutation(snapshotOkx),
  history: ownerProcedure.query(async () => {
    const db = await storage();
    const account = okxAccountKey();
    const rows = await db.execute(
      sql`SELECT kind,ts,payload FROM okx_records WHERE account=${account} ORDER BY ts ASC`
    );
    return Array.from(rows) as {
      kind: string;
      ts: string;
      payload: Record<string, unknown>;
    }[];
  }),
  // One bounded page per request, with a client-held continuation cursor. No
  // serverless timeout loses progress; bill IDs make repeat syncs idempotent.
  syncBills: ownerProcedure
    .input(z.object({ after: z.string().regex(/^\d+$/).optional() }))
    .mutation(async ({ input }) => {
      const rows = await okxGet<OkxRow>("/api/v5/account/bills-archive", {
        limit: "100",
        ...(input.after ? { after: input.after } : {}),
      });
      await save(
        "bill",
        rows.map(row => ({ id: row.billId, ts: Number(row.ts), payload: row }))
      );
      const next = rows.length === 100 ? rows.at(-1)!.billId : null;
      if (next && next === input.after)
        throw new Error("欧易分页未推进，请稍后重试");
      return { count: rows.length, next };
    }),
  syncSource: ownerProcedure
    .input(
      z.object({
        source: z.enum([
          "deposits",
          "withdrawals",
          "positions",
          "funding",
          "SPOT",
          "MARGIN",
          "SWAP",
          "FUTURES",
          "OPTION",
        ]),
        after: z.string().regex(/^\d+$/).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const configs: Record<
        string,
        {
          path: string;
          id: string;
          time: string;
          cursor: string;
          limit: string;
        }
      > = {
        deposits: {
          path: "/api/v5/asset/deposit-history",
          id: "depId",
          time: "ts",
          cursor: "before",
          limit: "100",
        },
        withdrawals: {
          path: "/api/v5/asset/withdrawal-history",
          id: "wdId",
          time: "ts",
          cursor: "before",
          limit: "100",
        },
        positions: {
          path: "/api/v5/account/positions-history",
          id: "posId",
          time: "uTime",
          cursor: "after",
          limit: "100",
        },
        funding: {
          path: "/api/v5/asset/bills-history",
          id: "billId",
          time: "ts",
          cursor: "after",
          limit: "100",
        },
      };
      const config = configs[input.source];
      const params: Record<string, string> = { limit: "100" };
      if (!config) params.instType = input.source;
      if (input.source === "funding") params.pagingType = "2";
      if (input.after) params[config?.cursor ?? "after"] = input.after;
      const kind = config ? input.source : `fills:${input.source}`;
      let rows: OkxRow[];
      try {
        rows = await okxGet<OkxRow>(
          config?.path ?? "/api/v5/trade/fills-history",
          params
        );
      } catch (error) {
        await save("coverage", [
          {
            id: kind,
            ts: Date.now(),
            payload: {
              source: kind,
              state: "error",
              updatedAt: Date.now(),
              message: error instanceof Error ? error.message : "读取失败",
            },
          },
        ]);
        throw error;
      }
      await save(
        kind,
        rows.map(row => ({
          id:
            input.source === "positions"
              ? `${row.posId}:${row.cTime}`
              : row[config?.id ?? "billId"],
          ts: Number(row[config?.time ?? "ts"]),
          payload: row,
        }))
      );
      const last = rows.at(-1);
      const next =
        rows.length === 100 && last
          ? input.source === "deposits" ||
            input.source === "withdrawals" ||
            input.source === "positions"
            ? last[config.time]
            : last[config?.id ?? "billId"]
          : null;
      if (next && next === input.after)
        throw new Error(
          "分页边界重复，请保留已保存记录并补充导入该时间点的数据"
        );
      const db = await storage();
      const account = okxAccountKey();
      const bounds = await db.execute(
        sql`SELECT min(ts) AS earliest, count(*)::int AS count FROM okx_records WHERE account=${account} AND kind=${kind}`
      );
      await save("coverage", [
        {
          id: kind,
          ts: Date.now(),
          payload: {
            source: kind,
            state: next ? "partial" : "window_complete",
            updatedAt: Date.now(),
            earliest: bounds[0]?.earliest ?? null,
            count: bounds[0]?.count ?? 0,
          },
        },
      ]);
      return { count: rows.length, next };
    }),
  archive: ownerProcedure.input(z.object({ year: z.number().int().min(2021).max(2100), quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]), apply: z.boolean().default(false) })).mutation(async ({ input }) => {
    const now = new Date();
    const requested = input.year * 4 + Number(input.quarter.slice(1)) - 1;
    const current = now.getUTCFullYear() * 4 + Math.floor(now.getUTCMonth() / 3);
    if (requested >= current) throw new Error("仅能申请已结束季度的归档");
    const params = { year: String(input.year), quarter: input.quarter };
    const result = await okxGet<OkxRow>("/api/v5/account/bills-history-archive", params, input.apply);
    const row = result[0] ?? {};
    // Return only official HTTPS download links. Never fetch arbitrary URLs on
    // the server or forward account credentials to the download destination.
    let url: string | null = null;
    if (row.fileHref) {
      try { const parsed = new URL(row.fileHref); if (parsed.protocol === "https:" && (parsed.hostname === "okx.com" || parsed.hostname.endsWith(".okx.com"))) url = parsed.href; } catch { /* unavailable link */ }
    }
    return { state: row.state ?? (row.result === "true" ? "requested" : "unavailable"), url };
  }),
  // Accept original bill JSON, not arbitrary calculated PnL. This supports
  // archived exports without guessing historical FX or cost basis.
  importBills: ownerProcedure
    .input(
      z
        .array(
          z
            .object({
              billId: z.string().regex(/^\d+$/),
              ts: z.string().regex(/^\d+$/),
              ccy: z.string().min(1),
              type: z.string(),
              pnl: z.string(),
              fee: z.string(),
            })
            .catchall(z.string())
        )
        .min(1)
        .max(5000)
    )
    .mutation(async ({ input }) => {
      await save(
        "bill",
        input.map(row => ({ id: row.billId, ts: Number(row.ts), payload: row }))
      );
      return { count: input.length };
    }),
});
