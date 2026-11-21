import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { okxGet, getOkxOverview, okxAccountKey, signOkx } from "./okx";
function credentials() {
  vi.stubEnv("OKX_API_KEY", "test-key"); vi.stubEnv("OKX_SECRET_KEY", "test-secret");
  vi.stubEnv("OKX_PASSPHRASE", "test-pass"); vi.stubEnv("OKX_API_HOST", "https://www.okx.com");
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("OKX read-only adapter", () => {
  it("signs exact query path", () => {
    expect(signOkx("s", "t", "/x?ccy=USD")).toBe(createHmac("sha256", "s").update("tGET/x?ccy=USD").digest("base64"));
  });
  it("never sends credentials to an unapproved host", async () => {
    credentials(); vi.stubEnv("OKX_API_HOST", "https://example.com"); const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    await expect(okxGet("/x")).rejects.toThrow("域名"); expect(fetcher).not.toHaveBeenCalled();
  });
  it("sanitizes exchange error text", async () => {
    credentials(); vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ code: "50101", msg: "test-secret", data: [] }) }));
    await expect(okxGet("/x")).rejects.toThrow("50101");
    await expect(okxGet("/x")).rejects.not.toThrow("test-secret");
  });
  it("isolates persisted records on key change", () => {
    credentials(); const key = okxAccountKey(); vi.stubEnv("OKX_API_KEY", "other"); expect(okxAccountKey()).not.toBe(key);
  });
  it("uses unified valuation without adding funding/earn twice", async () => {
    credentials(); vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, json: async () => ({ code: "0", data: url.includes("asset-valuation") ? [{ totalBal: "150", ts: "1700000000000", details: { trading: "100", funding: "30", earn: "20" } }] : [] }) })));
    expect((await getOkxOverview()).valuation.totalBal).toBe("150");
  });
});

import { summarizeOkxBills } from "../shared/okxAnalytics";
it("excludes transfer principal, preserves fee sign and separates currencies", () => {
  const base = { ts: "1700000000000", ccy: "USDT", instId: "BTC-USDT-SWAP" };
  const result = summarizeOkxBills([
    { ...base, pnl: "", fee: "", balChg: "10000" },
    { ...base, pnl: "100", fee: "-2" },
    { ...base, pnl: "0", fee: "1" },
    { ...base, ccy: "BTC", pnl: "5", fee: "0" },
  ], "USDT");
  expect(result.daily[0].pnl).toBe(99);
  expect(result.symbols[0].pnl).toBe(99);
});

import { okxCollectedMetrics } from "../shared/okxAnalytics";
it("counts successful transfers once and does not double-charge closed-position fees", () => {
  const result = okxCollectedMetrics([
    { kind: "deposits", payload: { ccy: "USDT", state: "2", amt: "100" } },
    { kind: "deposits", payload: { ccy: "USDT", state: "0", amt: "999" } },
    { kind: "withdrawals", payload: { ccy: "USDT", state: "2", amt: "20" } },
    { kind: "funding", payload: { ccy: "USDT", balChg: "1000", type: "20" } },
    { kind: "positions", payload: { ccy: "USDT", type: "2", realizedPnl: "18", fee: "-2" } },
    { kind: "positions", payload: { ccy: "USDT", type: "3", realizedPnl: "-6" } },
    { kind: "positions", payload: { ccy: "USDT", type: "1", realizedPnl: "50" } },
    { kind: "positions", payload: { ccy: "BTC", type: "2", realizedPnl: "3" } },
  ], "USDT");
  expect(result.netDeposits).toBe(80);
  expect(result.closedCount).toBe(2);
  expect(result.realizedPnl).toBe(12);
  expect(result.winRate).toBe(50);
  expect(result.payoffRatio).toBe(3);
});
