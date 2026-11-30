import { afterEach, expect, it, vi } from "vitest";
import { historicalPolymarketPoint } from "./polymarketHistory.js";

afterEach(() => vi.unstubAllGlobals());
const summary = {
  date: "2026-04-23",
  cut: "2026-04-24T00:00:00Z",
  closed_block: 85934377,
  value: 3.349776,
  value_by_source: { basis: 0 },
};
const rpc = [
  { id: 1, result: "0x89" },
  { id: 2, result: "0x" },
  { id: 3, result: "0x" },
  { id: 4, result: "0x1234" },
  { id: 5, result: "0x3b599d9e" },
];
function mock(s: unknown, r: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async (url: string) =>
        new Response(
          JSON.stringify(
            url.includes("positions/snapshot") ? { summary: s } : r
          )
        )
    )
  );
}
it("combines historical collateral and position value", async () => {
  mock(summary, rpc);
  const point = await historicalPolymarketPoint("2026-04-23");
  expect(point.cash).toBe(Number(BigInt("0x3b599d9e")) / 1e6);
  expect(point.equity).toBeCloseTo(point.cash + 3.349776);
});
it("refuses fallback cost-basis prices", async () => {
  mock({ ...summary, value_by_source: { basis: 1 } }, rpc);
  await expect(historicalPolymarketPoint("2026-04-23")).rejects.toThrow("持仓");
});
it("explicitly marks fallback cost-basis prices as estimates when enabled", async () => {
  mock({ ...summary, value_by_source: { basis: 1 } }, rpc);
  expect((await historicalPolymarketPoint("2026-04-23", true)).estimated).toBe(
    true
  );
});
it("refuses archive RPC errors", async () => {
  mock(
    summary,
    rpc.map(row =>
      row.id === 5 ? { id: 5, error: { message: "archive unavailable" } } : row
    )
  );
  await expect(historicalPolymarketPoint("2026-04-23")).rejects.toThrow("现金");
});
it("reports rate limiting so the date can be retried", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("", { status: 429 }))
  );
  await expect(historicalPolymarketPoint("2026-04-23")).rejects.toThrow(
    "限流（429）"
  );
});
it("reports a historical position connection failure without exposing the endpoint", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("private endpoint");
    })
  );
  await expect(historicalPolymarketPoint("2026-04-23")).rejects.toThrow(
    "历史持仓请求超时或网络连接失败"
  );
});
