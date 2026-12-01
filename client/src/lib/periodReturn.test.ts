import { expect, it } from "vitest";
import { periodReturn } from "./periodReturn";
it("rebases at the preceding observed value near the cutoff", () => {
  const result = periodReturn(
    [
      { ts: 100, equity: 1000 },
      { ts: 200, equity: 1100 },
    ],
    150
  );
  expect(result.points[0].value).toBe(0);
  expect(result.points[1].value).toBeCloseTo(10);
});
it("does not use a stale or zero starting value", () => {
  const result = periodReturn(
    [
      { ts: 1, equity: 100 },
      { ts: 90000000, equity: 0 },
      { ts: 90000100, equity: 200 },
    ],
    90000000
  );
  expect(result.baseline?.equity).toBe(200);
  expect(result.points).toHaveLength(1);
});
