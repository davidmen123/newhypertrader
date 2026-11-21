import { z } from "zod";
import { sql } from "drizzle-orm";
import { ownerProcedure, router } from "../_core/trpc.js";
import { getDb } from "../db.js";
import { getOkxOverview, okxAccountKey, okxConfigured, okxGet, type OkxRow } from "../okx.js";

async function storage() {
  const db = await getDb();
  if (!db) throw new Error("需要配置数据库以保存欧易历史数据");
  await db.execute(sql`CREATE TABLE IF NOT EXISTS okx_records (
    account text NOT NULL, kind text NOT NULL, id text NOT NULL,
    ts bigint NOT NULL, payload jsonb NOT NULL,
    PRIMARY KEY(account, kind, id))`);
  return db;
}
async function save(kind: string, rows: { id: string; ts: number; payload: unknown }[]) {
  const db = await storage();
  const account = okxAccountKey();
  for (const row of rows) {
    if (!row.id || !Number.isFinite(row.ts) || row.ts <= 0) throw new Error("欧易记录格式错误");
    await db.execute(sql`INSERT INTO okx_records(account,kind,id,ts,payload)
      VALUES(${account},${kind},${row.id},${row.ts},${JSON.stringify(row.payload)}::jsonb)
      ON CONFLICT(account,kind,id) DO UPDATE SET payload=excluded.payload, ts=excluded.ts`);
  }
}
export async function snapshotOkx() {
  const overview = await getOkxOverview();
  const ts = Number(overview.valuation.ts);
  await save("equity", [{ id: String(Math.floor(ts / 3600000)), ts, payload: overview.valuation }]);
  return overview;
}
export const okxRouter = router({
  status: ownerProcedure.query(() => ({ configured: okxConfigured() })),
  overview: ownerProcedure.query(getOkxOverview),
  snapshot: ownerProcedure.mutation(snapshotOkx),
  history: ownerProcedure.query(async () => {
    const db = await storage();
    const account = okxAccountKey();
    const rows = await db.execute(sql`SELECT kind,ts,payload FROM okx_records WHERE account=${account} ORDER BY ts ASC`);
    return Array.from(rows) as { kind: string; ts: string; payload: Record<string, unknown> }[];
  }),
  // One bounded page per request, with a client-held continuation cursor. No
  // serverless timeout loses progress; bill IDs make repeat syncs idempotent.
  syncBills: ownerProcedure.input(z.object({ after: z.string().regex(/^\d+$/).optional() })).mutation(async ({ input }) => {
    const rows = await okxGet<OkxRow>("/api/v5/account/bills-archive", { limit: "100", ...(input.after ? { after: input.after } : {}) });
    await save("bill", rows.map(row => ({ id: row.billId, ts: Number(row.ts), payload: row })));
    const next = rows.length === 100 ? rows.at(-1)!.billId : null;
    if (next && next === input.after) throw new Error("欧易分页未推进，请稍后重试");
    return { count: rows.length, next };
  }),
  // Accept original bill JSON, not arbitrary calculated PnL. This supports
  // archived exports without guessing historical FX or cost basis.
  importBills: ownerProcedure.input(z.array(z.object({
    billId: z.string().regex(/^\d+$/), ts: z.string().regex(/^\d+$/),
    ccy: z.string().min(1), type: z.string(), pnl: z.string(), fee: z.string(),
  }).catchall(z.string())).min(1).max(5000)).mutation(async ({ input }) => {
    await save("bill", input.map(row => ({ id: row.billId, ts: Number(row.ts), payload: row })));
    return { count: input.length };
  }),
});
