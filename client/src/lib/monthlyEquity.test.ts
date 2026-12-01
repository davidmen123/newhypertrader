import { expect, it } from "vitest";
import { monthlyEquity } from "./monthlyEquity";
const t = (s: string) => Date.parse(s);

it("uses initial deposit, previous UTC month end and the latest current observation", () => {
  const rows = monthlyEquity(
    [
      { ts: t("2026-04-30T23:59:59.999Z"), equity: 1010 },
      { ts: t("2026-05-31T23:59:59.999Z"), equity: 1000 },
      { ts: t("2026-06-15T03:00:00Z"), equity: 1020 },
    ],
    1000,
    "2026-04",
    t("2026-06-15T06:00:00Z")
  );
  expect(rows.map(r => r.month)).toEqual(["2026-04", "2026-05", "2026-06"]);
  expect(rows[0].percent).toBeCloseTo(1);
  expect(rows[1].percent).toBeCloseTo((-10 / 1010) * 100);
  expect(rows[2].percent).toBeCloseTo(2);
  expect(rows[2].current).toBe(true);
});
it("does not fabricate a month-end when the point is missing", () => {
  const rows = monthlyEquity(
    [
      { ts: t("2026-04-29T23:59:59.999Z"), equity: 1000 },
      { ts: t("2026-05-31T23:59:59.999Z"), equity: 1100 },
    ],
    1000,
    "2026-04",
    t("2026-06-10T00:00:00Z")
  );
  expect(rows[0].percent).toBeNull();
  expect(rows[1].percent).toBeNull();
});
it("restores November and December returns when the exact November month-end arrives", () => {
  const now = t("2026-12-01T02:00:00Z");
  const october = { ts: t("2026-10-31T23:59:59.999Z"), equity: 1100 };
  const november = { ts: t("2026-11-30T23:59:59.999Z"), equity: 1200 };
  const december = { ts: t("2026-12-01T01:20:00Z"), equity: 1212 };
  const rows = monthlyEquity([october, november, december], 1000, "2026-10", now);
  expect(rows[1].percent).toBeCloseTo(100 / 1100 * 100);
  expect(rows[2].percent).toBeCloseTo(1);
});
