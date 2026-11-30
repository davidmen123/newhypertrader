import { afterEach, describe, expect, it, vi } from "vitest";
import { POLYMARKET_WALLET, readPolymarketEquity } from "./polymarket.js";

afterEach(() => vi.unstubAllGlobals());
const rpc = [
  { id: 3, result: "0x" + (55646062).toString(16) },
  { id: 1, result: "0x89" },
  { id: 2, result: "0x6" },
];
function mockFetch(balance: unknown, value: unknown = 1147.125) {
  const fetch = vi.fn(
    async (url: string) =>
      new Response(
        JSON.stringify(
          url.includes("/v2/value")
            ? { data: { proxy_wallet: POLYMARKET_WALLET, value } }
            : balance
        )
      )
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
describe("Polymarket equity", () => {
  it("adds cash to positions, accepting unordered RPC batch results", async () => {
    mockFetch(rpc);
    const point = await readPolymarketEquity();
    expect(point.cash).toBe(55.646062);
    expect(point.equity).toBeCloseTo(1202.771062, 6);
  });
  it("rejects missing cash instead of treating it as zero", async () => {
    mockFetch([{ id: 3, error: { code: -1 } }]);
    await expect(readPolymarketEquity()).rejects.toThrow("现金余额");
  });
  it("rejects a wrong chain", async () => {
    mockFetch(rpc.map(row => (row.id === 1 ? { ...row, result: "0x1" } : row)));
    await expect(readPolymarketEquity()).rejects.toThrow("现金余额");
  });
  it("rejects a missing position valuation", async () => {
    mockFetch(rpc, null);
    await expect(readPolymarketEquity()).rejects.toThrow("持仓估值");
  });
  it("accepts genuine zero cash and positions", async () => {
    mockFetch(
      rpc.map(row => (row.id === 3 ? { ...row, result: "0x0" } : row)),
      0
    );
    expect((await readPolymarketEquity()).equity).toBe(0);
  });
});
