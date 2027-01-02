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
  positions: ownerProcedure.query(async () => {
    const positions: { id: string; title: string; outcome: string; size: number; avgPrice: number; currentPrice: number; value: number; pnl: number }[] = [];
    const seen = new Set<string>();
    let cursor: string | null = null;
    for (let page = 0; page < 100; page++) {
      const params = new URLSearchParams({ user: POLYMARKET_WALLET, status: "OPEN", limit: "100" });
      if (cursor) params.set("cursor", cursor);
      const response = await fetch(`https://data-api.polymarket.com/v2/positions?${params}`, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error(`持仓读取失败（HTTP ${response.status}）`);
      const result = await response.json();
      if (!Array.isArray(result.data) || !result.pagination || typeof result.pagination.has_more !== "boolean") throw new Error("持仓数据不完整");
      for (const row of result.data) {
        const numbers = [row.current_size, row.avg_price, row.current_price, row.current_value, row.unrealized_pnl];
        if (typeof row.token_id !== "string" || numbers.some(value => typeof value !== "number" || !Number.isFinite(value))) throw new Error("持仓数据不完整");
        if (row.redeemable === true || row.current_value < 0.01) continue;
        positions.push({ id: row.token_id, title: typeof row.title === "string" && row.title ? row.title : "未命名市场", outcome: typeof row.outcome === "string" && row.outcome ? row.outcome : "—", size: row.current_size, avgPrice: row.avg_price, currentPrice: row.current_price, value: row.current_value, pnl: row.unrealized_pnl });
      }
      const next = result.pagination.next_cursor;
      if (!result.pagination.has_more && next == null) return positions;
      if (!result.pagination.has_more || typeof next !== "string" || !next || seen.has(next)) throw new Error("持仓分页不完整");
      seen.add(next);
      cursor = next;
    }
    throw new Error("持仓数量超出读取范围");
  }),
  closedStats: ownerProcedure.query(async () => {
    const values: number[] = [];
    const seen = new Set<string>();
    let cursor: string | null = null;
    for (let page = 0; page < 100; page++) {
      const params = new URLSearchParams({ user: POLYMARKET_WALLET, status: "CLOSED", limit: "1000" });
      if (cursor) params.set("cursor", cursor);
      const response = await fetch(`https://data-api.polymarket.com/v2/positions?${params}`, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error(`已结束仓位读取失败（HTTP ${response.status}）`);
      const result = await response.json() as { data?: unknown; pagination?: { next_cursor?: unknown; has_more?: unknown } };
      if (!Array.isArray(result.data) || !result.pagination || typeof result.pagination.has_more !== "boolean") throw new Error("已结束仓位数据不完整");
      for (const row of result.data) {
        if (typeof row.realized_pnl !== "number" || !Number.isFinite(row.realized_pnl)) throw new Error("已结束仓位盈亏数据不完整");
        values.push(row.realized_pnl);
      }
      const next = result.pagination.next_cursor;
      if (!result.pagination.has_more && next == null) {
        const wins = values.filter(x => x > 0), losses = values.filter(x => x < 0);
        return { count: values.length, wins: wins.length, losses: losses.length, winRate: wins.length + losses.length ? wins.length / (wins.length + losses.length) : null, payoff: wins.length && losses.length ? (wins.reduce((a,b)=>a+b,0)/wins.length) / Math.abs(losses.reduce((a,b)=>a+b,0)/losses.length) : null };
      }
      if (!result.pagination.has_more || typeof next !== "string" || !next || seen.has(next)) throw new Error("已结束仓位分页不完整");
      seen.add(next);
      cursor = next;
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
