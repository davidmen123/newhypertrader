type Point = { ts: number; equity: number };
export type MonthlyReturn = {
  month: string;
  profit: number | null;
  percent: number | null;
  current: boolean;
};

/** Compare UTC month-end equity with the previous month-end, or initial funding
 * for the first month. Current month uses the latest actual observation. */
export function monthlyEquity(
  points: Point[],
  initial: number,
  startMonth: string,
  now: number
): MonthlyReturn[] {
  if (
    !Number.isFinite(initial) ||
    initial <= 0 ||
    !/^\d{4}-\d{2}$/.test(startMonth) ||
    !Number.isFinite(now)
  )
    return [];
  const start = Date.parse(`${startMonth}-01T00:00:00Z`);
  if (!Number.isFinite(start)) return [];
  const currentMonth = new Date(now).toISOString().slice(0, 7);
  const sorted = points
    .filter(
      p =>
        Number.isFinite(p.ts) &&
        Number.isFinite(p.equity) &&
        p.equity >= 0 &&
        p.ts <= now
    )
    .slice()
    .sort((a, b) => a.ts - b.ts);
  const out: MonthlyReturn[] = [];
  let base: number | null = initial;
  for (
    let cursor = start;
    new Date(cursor).toISOString().slice(0, 7) <= currentMonth;

  ) {
    const d = new Date(cursor),
      month = d.toISOString().slice(0, 7);
    const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    const current = month === currentMonth;
    const candidates = sorted.filter(p => p.ts >= cursor && p.ts < end);
    const last = candidates.at(-1);
    const close = last && (current || last.ts === end - 1) ? last.equity : null;
    const profit: number | null =
      close !== null && base !== null ? close - base : null;
    const percent: number | null =
      profit !== null && base !== null && base > 0
        ? (profit / base) * 100
        : null;
    out.push({ month, profit, percent, current });
    base = close;
    cursor = end;
  }
  return out;
}
