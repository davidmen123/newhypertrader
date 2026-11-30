const DAY = 86400000;

/** Fill missing UTC day-end points using the mean of the surrounding records.
 * Returned data is for display only; the saved observations are unchanged. */
export function fillEquityGaps<T extends { ts: number; equity: number }>(
  points: T[]
): Array<{ ts: number; equity: number }> {
  const result: Array<{ ts: number; equity: number }> = [];
  for (let i = 0; i < points.length; i++) {
    const current = points[i];
    const previous = points[i - 1];
    if (
      previous &&
      current.ts - previous.ts > DAY * 1.5 &&
      Number.isFinite(previous.equity) &&
      Number.isFinite(current.equity)
    ) {
      for (
        let ts = (Math.floor((previous.ts + 1) / DAY) + 1) * DAY - 1;
        ts < current.ts;
        ts += DAY
      ) {
        if (ts > previous.ts)
          result.push({ ts, equity: (previous.equity + current.equity) / 2 });
      }
    }
    result.push({ ts: current.ts, equity: current.equity });
  }
  return result;
}
