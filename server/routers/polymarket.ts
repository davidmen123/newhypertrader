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

export async function backfillPolymarket(date: string) {
  const input = { date };
  if (
    input.date < "2026-04-23" ||
    input.date >= new Date().toISOString().slice(0, 10)
  )
    throw new Error("日期超出可补录范围");
  const db = await storage();
  try {
    const point = await historicalPolymarketPoint(input.date);
    await db.transaction(async (tx: typeof db) => {
      const inserted =
        await tx.execute(sql`INSERT INTO polymarket_equity(wallet,hour,ts,cash,positions,equity)
          VALUES(${POLYMARKET_WALLET},${Math.floor(point.ts / 3600000)},${point.ts},${point.cash},${point.positions},${point.equity})
          ON CONFLICT(wallet,hour) DO UPDATE SET ts=excluded.ts,cash=excluded.cash,positions=excluded.positions,equity=excluded.equity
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
}

export async function ensurePreviousPolymarketMonthEnd(now = Date.now()) {
  const current = new Date(now);
  const cut = Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), 1);
  const day = new Date(cut - 1).toISOString().slice(0, 10);
  if (day < "2026-04-23") return { ok: true as const, skipped: true };
  const db = await storage();
  const existing = await db.execute(
    sql`SELECT 1 FROM polymarket_equity WHERE wallet=${POLYMARKET_WALLET} AND ts=${cut - 1} LIMIT 1`
  );
  if (Array.from(existing).length) return { ok: true as const, skipped: true };
  return backfillPolymarket(day);
}

export const polymarketRouter = router({
  snapshot: ownerProcedure.mutation(snapshotPolymarket),
  backfill: ownerProcedure
    .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .mutation(({ input }) => backfillPolymarket(input.date)),
  ensureMonthEnd: ownerProcedure.mutation(() =>
    ensurePreviousPolymarketMonthEnd()
  ),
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
  closedStats: ownerProcedure.query(async () => {
    const values: number[] = [];
    for (let offset = 0; offset <= 10000; offset += 50) {
      const response = await fetch(`https://data-api.polymarket.com/closed-positions?user=${POLYMARKET_WALLET}&limit=50&offset=${offset}`, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("已结束仓位读取失败");
      const rows: unknown = await response.json();
      if (!Array.isArray(rows)) throw new Error("已结束仓位数据不完整");
      for (const row of rows) {
        if (typeof row.realizedPnl !== "number" || !Number.isFinite(row.realizedPnl)) throw new Error("已结束仓位盈亏数据不完整");
        values.push(row.realizedPnl);
      }
      if (rows.length < 50) {
        const wins = values.filter(x => x > 0), losses = values.filter(x => x < 0);
        return { count: values.length, wins: wins.length, losses: losses.length, winRate: wins.length + losses.length ? wins.length / (wins.length + losses.length) : null, payoff: wins.length && losses.length ? (wins.reduce((a,b)=>a+b,0)/wins.length) / Math.abs(losses.reduce((a,b)=>a+b,0)/losses.length) : null };
      }
    }
    throw new Error("仓位数量超出读取范围，无法完整统计");
  }),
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
