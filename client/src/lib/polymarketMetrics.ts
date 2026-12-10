export function polymarketMetrics(points: { ts: number; equity: number }[]) {
  const valid = points.filter(p => Number.isFinite(p.ts) && Number.isFinite(p.equity) && p.equity > 0).sort((a,b) => a.ts - b.ts);
  if (valid.length < 2) return { annual: null, sharpe: null, sortino: null, maxDrawdown: null, calmar: null, days: 0 };
  const first = valid[0], last = valid[valid.length - 1], days = (last.ts - first.ts) / 86400000;
  const annual = days >= 30 ? Math.pow(last.equity / first.equity, 365 / days) - 1 : null;
  let peak = first.equity, maxDrawdown = 0;
  for (const p of valid) { peak = Math.max(peak, p.equity); maxDrawdown = Math.max(maxDrawdown, 1 - p.equity / peak); }
  const daily = new Map<number, typeof first>();
  for (const p of valid) daily.set(Math.floor(p.ts / 86400000), p);
  const rows = Array.from(daily.entries()).sort((a,b) => a[0]-b[0]);
  const returns: number[] = [];
  for (let i=1;i<rows.length;i++) if (rows[i][0] - rows[i-1][0] === 1) returns.push(rows[i][1].equity / rows[i-1][1].equity - 1);
  const mean = returns.reduce((a,b)=>a+b,0) / returns.length;
  const sd = Math.sqrt(returns.reduce((sum,x)=>sum+(x-mean)**2,0) / (returns.length-1));
  const sharpe = returns.length >= 30 && sd > 0 ? mean / sd * Math.sqrt(365) : null;
  const downside = Math.sqrt(returns.reduce((sum, x) => sum + Math.min(0, x) ** 2, 0) / returns.length);
  const sortino = returns.length >= 30 && downside > 0 ? mean / downside * Math.sqrt(365) : null;
  return { annual, sharpe, sortino, maxDrawdown, calmar: annual !== null && maxDrawdown > 0 ? annual / maxDrawdown : null, days };
}
