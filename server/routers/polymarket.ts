import { sql } from "drizzle-orm";
import { ownerProcedure, router } from "../_core/trpc.js";
import { getDb } from "../db.js";
import { POLYMARKET_WALLET, readPolymarketEquity } from "../polymarket.js";
import { historicalPolymarketPoint } from "../polymarketHistory.js";
import { z } from "zod";

async function storage() {
  const db = await getDb();
  if (!db) throw new Error("数据库未连接，无法保存净值历史");
  await db.execute(sql`CREATE TABLE IF NOT EXISTS polymarket_equity (
    wallet text NOT NULL, hour bigint NOT NULL, ts bigint NOT NULL,
    cash numeric NOT NULL, positions numeric NOT NULL, equity numeric NOT NULL,
    PRIMARY KEY(wallet, hour))`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS polymarket_backfill_errors (
    wallet text NOT NULL, day text NOT NULL, reason text NOT NULL,
    attempts integer NOT NULL DEFAULT 1, updated_at bigint NOT NULL,
    PRIMARY KEY(wallet, day))`);
  await db.execute(
    sql`ALTER TABLE polymarket_equity ADD COLUMN IF NOT EXISTS estimated boolean NOT NULL DEFAULT false`
  );
  return db;
}

export async function snapshotPolymarket() {
  const point = await readPolymarketEquity();
  const db = await storage();
  await db.execute(sql`INSERT INTO polymarket_equity(wallet,hour,ts,cash,positions,equity)
    VALUES(${POLYMARKET_WALLET},${Math.floor(point.ts / 3600000)},${point.ts},${point.cash},${point.positions},${point.equity})
    ON CONFLICT(wallet,hour) DO UPDATE SET ts=excluded.ts,cash=excluded.cash,positions=excluded.positions,equity=excluded.equity,estimated=false
    WHERE polymarket_equity.ts < excluded.ts`);
  return point;
}

export const polymarketRouter = router({
  snapshot: ownerProcedure.mutation(snapshotPolymarket),
  backfill: ownerProcedure
    .input(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        allowEstimate: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      if (
        input.date < "2026-04-23" ||
        input.date >= new Date().toISOString().slice(0, 10)
      )
        throw new Error("日期超出可补录范围");
      const db = await storage();
      try {
        const point = await historicalPolymarketPoint(
          input.date,
          input.allowEstimate === true
        );
        await db.transaction(async (tx: typeof db) => {
          const inserted =
            await tx.execute(sql`INSERT INTO polymarket_equity(wallet,hour,ts,cash,positions,equity,estimated)
          VALUES(${POLYMARKET_WALLET},${Math.floor(point.ts / 3600000)},${point.ts},${point.cash},${point.positions},${point.equity},${point.estimated})
          ON CONFLICT(wallet,hour) DO UPDATE SET ts=excluded.ts,cash=excluded.cash,positions=excluded.positions,equity=excluded.equity,estimated=excluded.estimated
          WHERE polymarket_equity.ts=excluded.ts RETURNING ts`);
          if (Array.from(inserted).length === 0)
            throw new Error("该时段已有其他净值记录，未覆盖");
          await tx.execute(
            sql`DELETE FROM polymarket_backfill_errors WHERE wallet=${POLYMARKET_WALLET} AND day=${input.date}`
          );
        });
        return { ok: true as const };
      } catch (error) {
        const message = error instanceof Error ? error.message : "未知错误";
        const reason = /^(历史|该时段|日期)/.test(message)
          ? message.slice(0, 180)
          : "请求或保存失败，请重试";
        await db.execute(sql`INSERT INTO polymarket_backfill_errors(wallet,day,reason,attempts,updated_at)
          VALUES(${POLYMARKET_WALLET},${input.date},${reason},1,${Date.now()})
          ON CONFLICT(wallet,day) DO UPDATE SET reason=excluded.reason,attempts=polymarket_backfill_errors.attempts+1,updated_at=excluded.updated_at`);
        return { ok: false as const, reason };
      }
    }),
  backfillErrors: ownerProcedure.query(async () => {
    const db = await storage();
    const rows = await db.execute(
      sql`SELECT day,reason,attempts,updated_at FROM polymarket_backfill_errors WHERE wallet=${POLYMARKET_WALLET} ORDER BY day ASC`
    );
    return Array.from(rows as Iterable<Record<string, string>>).map(row => ({
      day: row.day,
      reason: row.reason,
      attempts: Number(row.attempts),
      updatedAt: Number(row.updated_at),
    }));
  }),
  history: ownerProcedure.query(async () => {
    const db = await storage();
    const rows = await db.execute(
      sql`SELECT ts,cash,positions,equity,estimated FROM polymarket_equity WHERE wallet=${POLYMARKET_WALLET} ORDER BY ts ASC`
    );
    return Array.from(rows as Iterable<Record<string, string>>).map(row => ({
      ts: Number(row.ts),
      cash: Number(row.cash),
      positions: Number(row.positions),
      equity: Number(row.equity),
      estimated: String(row.estimated) === "true",
    }));
  }),
});
