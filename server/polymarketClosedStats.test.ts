import { afterEach, expect, it, vi } from "vitest";
import { polymarketRouter } from "./routers/polymarket";
import type { TrpcContext } from "./_core/context";
const ctx = { isAdmin: true } as TrpcContext;
afterEach(() => vi.unstubAllGlobals());
it("reads all v2 pages and calculates closed-position statistics", async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ data: [{ realized_pnl: 10 }, { realized_pnl: -5 }], pagination: { has_more: true, next_cursor: "next" } })).mockResolvedValueOnce(Response.json({ data: [{ realized_pnl: 0 }, { realized_pnl: 20 }], pagination: { has_more: false, next_cursor: null } }));
  vi.stubGlobal("fetch", mock);
  const result = await polymarketRouter.createCaller(ctx).closedStats();
  expect(result).toMatchObject({ count: 4, wins: 2, losses: 1, winRate: 2 / 3, payoff: 3 });
  expect(String(mock.mock.calls[1][0])).toContain("cursor=next");
});
it("rejects incomplete pagination instead of reporting partial totals", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: [{ realized_pnl: 10 }], pagination: { has_more: true, next_cursor: null } })));
  await expect(polymarketRouter.createCaller(ctx).closedStats()).rejects.toThrow("分页不完整");
});
