type Point = { ts: number; equity: number };
/** Use the last observed point before the cutoff when it is at most one day old.
 * Otherwise start with the first observed point inside the window. */
export function periodReturn(points: Point[], cutoff: number) {
  const ordered = points
    .filter(
      p => Number.isFinite(p.ts) && Number.isFinite(p.equity) && p.equity >= 0
    )
    .slice()
    .sort((a, b) => a.ts - b.ts);
  const before = ordered.filter(p => p.ts <= cutoff).at(-1);
  const baseline =
    before && before.equity > 0 && cutoff - before.ts <= 86400000
      ? before
      : ordered.find(p => p.ts >= cutoff && p.equity > 0);
  if (!baseline) return { baseline: null, points: [] };
  const selected = [
    baseline,
    ...ordered.filter(p => p.ts > baseline.ts && p.ts >= cutoff),
  ];
  return {
    baseline,
    points: selected.map(p => ({
      ...p,
      value: (p.equity / baseline.equity - 1) * 100,
    })),
  };
}
