import { expect, it } from "vitest";
import { fillEquityGaps } from "./fillEquityGaps";

it("fills consecutive missing daily points with the surrounding mean", () => {
  const d = 86400000;
  expect(
    fillEquityGaps([
      { ts: d - 1, equity: 1000 },
      { ts: 4 * d - 1, equity: 1100 },
    ])
  ).toEqual([
    { ts: d - 1, equity: 1000 },
    { ts: 2 * d - 1, equity: 1050 },
    { ts: 3 * d - 1, equity: 1050 },
    { ts: 4 * d - 1, equity: 1100 },
  ]);
});
it("does not fill before the first or after the last observation", () => {
  expect(fillEquityGaps([{ ts: 50, equity: 4 }])).toEqual([
    { ts: 50, equity: 4 },
  ]);
});
it("does not manufacture points for short gaps", () => {
  const points = [
    { ts: 0, equity: 100 },
    { ts: 86400000, equity: 110 },
  ];
  expect(fillEquityGaps(points)).toEqual(points);
});
