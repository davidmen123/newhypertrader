import { sql } from "drizzle-orm";
import { ownerProcedure, router } from "../_core/trpc.js";
import { getDb } from "../db.js";
import { POLYMARKET_WALLET, readPolymarketEquity } from "../polymarket.js";

async function storage() {
  const db = await getDb();
  if (!db) throw new Error("数据库未连接，无法保存净值历史");
  await db.execute(sql`CREATE TABLE IF NOT EXISTS polymarket_equity (
    wallet text NOT NULL, hour bigint NOT NULL, ts bigint NOT NULL,
    cash numeric NOT NULL, positions numeric NOT NULL, equity numeric NOT NULL,
    PRIMARY KEY(wallet, hour))`);
  return db;
}

export async function snapshotPolymarket() {
  const point = await readPolymarketEquity();
  const db = await storage();
  await db.execute(sql`INSERT INTO polymarket_equity(wallet,hour,ts,cash,positions,equity)
    VALUES(${POLYMARKET_WALLET},${Math.floor(point.ts / 3600000)},${point.ts},${point.cash},${point.positions},${point.equity})
    ON CONFLICT(wallet,hour) DO UPDATE SET ts=excluded.ts,cash=excluded.cash,positions=excluded.positions,equity=excluded.equity
    WHERE polymarket_equity.ts < excluded.ts`);
  return point;
}

export const polymarketRouter = router({
  snapshot: ownerProcedure.mutation(snapshotPolymarket),
  history: ownerProcedure.query(async () => {
    const db = await storage();
    const rows = await db.execute(
      sql`SELECT ts,cash,positions,equity FROM polymarket_equity WHERE wallet=${POLYMARKET_WALLET} ORDER BY ts ASC`
    );
    return Array.from(rows as Iterable<Record<string, string>>).map(row => ({
      ts: Number(row.ts),
      cash: Number(row.cash),
      positions: Number(row.positions),
      equity: Number(row.equity),
    }));
  }),
});
