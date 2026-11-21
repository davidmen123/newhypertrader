export function summarizeOkxBills(
  bills: Record<string, unknown>[],
  currency: string
) {
  const daily = new Map<string, number>();
  const symbols = new Map<string, number>();
  for (const bill of bills) {
    if (bill.ccy !== currency) continue;
    // balChg includes purchases, principal and transfers. Never treat it as PnL.
    // OKX fee is signed: negative expense, positive rebate.
    const pnl = bill.pnl === "" || bill.pnl == null ? 0 : Number(bill.pnl);
    const fee = bill.fee === "" || bill.fee == null ? 0 : Number(bill.fee);
    const ts = Number(bill.ts);
    if (!Number.isFinite(pnl) || !Number.isFinite(fee) || !Number.isFinite(ts))
      continue;
    const amount = pnl + fee;
    const day = new Date(ts + 8 * 3600000).toISOString().slice(0, 10);
    daily.set(day, (daily.get(day) ?? 0) + amount);
    const symbol = String(bill.instId || "账户费用及收入");
    symbols.set(symbol, (symbols.get(symbol) ?? 0) + amount);
  }
  let cumulative = 0;
  return {
    daily: Array.from(daily)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, pnl]) => ({ date, pnl, cumulative: (cumulative += pnl) })),
    symbols: Array.from(symbols)
      .map(([symbol, pnl]) => ({ symbol, pnl }))
      .sort((a, b) => b.pnl - a.pnl),
  };
}

export function okxCollectedMetrics(
  records: { kind: string; payload: Record<string, unknown> }[],
  currency: string
) {
  const number = (v: unknown) =>
    v === "" || v == null
      ? null
      : Number.isFinite(Number(v))
        ? Number(v)
        : null;
  const flows = records.filter(
    r =>
      (r.kind === "deposits" || r.kind === "withdrawals") &&
      r.payload.ccy === currency &&
      r.payload.state === "2"
  );
  const deposits = flows
    .filter(r => r.kind === "deposits")
    .reduce((sum, r) => sum + (number(r.payload.amt) ?? 0), 0);
  const withdrawals = flows
    .filter(r => r.kind === "withdrawals")
    .reduce((sum, r) => sum + (number(r.payload.amt) ?? 0), 0);
  // Full-close/liquidation records only. Partial close records must not count
  // as independent completed trades. Exchange realizedPnl already includes fees.
  const closed = records
    .filter(
      r =>
        r.kind === "positions" &&
        r.payload.ccy === currency &&
        ["2", "3"].includes(String(r.payload.type))
    )
    .map(r => number(r.payload.realizedPnl))
    .filter((v): v is number => v !== null);
  const wins = closed.filter(v => v > 0),
    losses = closed.filter(v => v < 0);
  const winSum = wins.reduce((a, b) => a + b, 0),
    lossSum = -losses.reduce((a, b) => a + b, 0);
  return {
    deposits,
    withdrawals,
    netDeposits: deposits - withdrawals,
    closedCount: closed.length,
    winRate: closed.length ? (wins.length / closed.length) * 100 : null,
    profitFactor: lossSum > 0 ? winSum / lossSum : null,
    payoffRatio:
      wins.length && losses.length
        ? winSum / wins.length / (lossSum / losses.length)
        : null,
    realizedPnl: closed.length ? winSum - lossSum : null,
  };
}
