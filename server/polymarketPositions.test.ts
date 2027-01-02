import { afterEach, expect, it, vi } from "vitest";
import { polymarketRouter } from "./routers/polymarket";
import type { TrpcContext } from "./_core/context";

const ctx = { isAdmin: true } as TrpcContext;
const row = { token_id: "123", title: "Market", outcome: "Yes", current_size: 12, avg_price: 0.4, current_price: 0.5, current_value: 6, unrealized_pnl: 1.2 };
afterEach(() => vi.unstubAllGlobals());

it("reads every open positions page and maps its values", async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ data: [row], pagination: { has_more: true, next_cursor: "next" } })).mockResolvedValueOnce(Response.json({ data: [{ ...row, token_id: "456" }], pagination: { has_more: false, next_cursor: null } }));
  vi.stubGlobal("fetch", fetchMock);
  const result = await polymarketRouter.createCaller(ctx).positions();
  expect(result).toHaveLength(2);
  expect(result[0]).toEqual({ id: "123", title: "Market", outcome: "Yes", size: 12, avgPrice: 0.4, currentPrice: 0.5, value: 6, pnl: 1.2 });
  expect(String(fetchMock.mock.calls[1][0])).toContain("cursor=next");
});

it("rejects incomplete pages instead of reporting partial positions", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: [row], pagination: { has_more: true, next_cursor: null } })));
  await expect(polymarketRouter.createCaller(ctx).positions()).rejects.toThrow("分页不完整");
});

it("omits redeemable and near-zero-value holdings", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: [row, { ...row, token_id: "old", current_value: 0 }, { ...row, token_id: "redeem", redeemable: true }], pagination: { has_more: false, next_cursor: null } })));
  expect((await polymarketRouter.createCaller(ctx).positions()).map(position => position.id)).toEqual(["123"]);
});
