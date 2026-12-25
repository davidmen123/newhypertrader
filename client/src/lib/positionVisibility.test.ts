import { describe, expect, it } from "vitest";
import { showPositionByValue } from "./positionVisibility";

describe("position value visibility", () => {
  it("hides known values below one dollar for long and short positions", () => {
    expect(showPositionByValue({ positionValue: "0.999", markPrice: "10" })).toBe(false);
    expect(showPositionByValue({ positionValue: "-0.5", markPrice: "10" })).toBe(false);
  });
  it("keeps positions at or above the threshold", () => {
    expect(showPositionByValue({ positionValue: "1", markPrice: "10" })).toBe(true);
    expect(showPositionByValue({ positionValue: "-1.01", markPrice: "10" })).toBe(true);
  });
  it("does not hide positions with unavailable prices or values", () => {
    expect(showPositionByValue({ positionValue: "0", markPrice: "0" })).toBe(true);
    expect(showPositionByValue({ positionValue: "0", markPrice: "10" })).toBe(true);
    expect(showPositionByValue({ positionValue: "", markPrice: "10" })).toBe(true);
    expect(showPositionByValue({ positionValue: "invalid", markPrice: "10" })).toBe(true);
  });
});
