export function summarizeOkxBills(bills: Record<string, unknown>[], currency: string) {
  const daily = new Map<string, number>();
  const symbols = new Map<string, number>();
  for (const bill of bills) {
    if (bill.ccy !== currency) continue;
    // balChg includes purchases, principal and transfers. Never treat it as PnL.
    // OKX fee is signed: negative expense, positive rebate.
    const pnl = bill.pnl === "" || bill.pnl == null ? 0 : Number(bill.pnl);
    const fee = bill.fee === "" || bill.fee == null ? 0 : Number(bill.fee);
    const ts = Number(bill.ts);
    if (!Number.isFinite(pnl) || !Number.isFinite(fee) || !Number.isFinite(ts)) continue;
    const amount = pnl + fee;
    const day = new Date(ts + 8 * 3600000).toISOString().slice(0, 10);
    daily.set(day, (daily.get(day) ?? 0) + amount);
    const symbol = String(bill.instId || "账户费用及收入");
    symbols.set(symbol, (symbols.get(symbol) ?? 0) + amount);
  }
  let cumulative = 0;
  return {
    daily: Array.from(daily).sort(([a], [b]) => a.localeCompare(b)).map(([date, pnl]) => ({ date, pnl, cumulative: cumulative += pnl })),
    symbols: Array.from(symbols).map(([symbol, pnl]) => ({ symbol, pnl })).sort((a, b) => b.pnl - a.pnl),
  };
}
