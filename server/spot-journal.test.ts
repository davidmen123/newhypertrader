import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";

const mocks = vi.hoisted(() => ({ role: "member", authenticated: true, request: vi.fn() }));
vi.mock("./courses/member-session.js", () => ({
  requireCourseMember: async () => {
    if (!mocks.authenticated) throw new TRPCError({ code: "UNAUTHORIZED" });
    return { role: mocks.role };
  },
  requireCourseOrigin: () => {},
}));
vi.mock("./courses/supabase.js", () => ({
  memberAuthEnabled: () => true,
  restPath: (table: string, params: Record<string, string> = {}) => `/rest/v1/${table}?${new URLSearchParams(params)}`,
  supabaseRequest: mocks.request,
}));
vi.mock("./courses/spot-image.js", () => ({ uploadSpotImage: vi.fn(), signSpotImage: vi.fn() }));
import { spotJournalRouter } from "./routers/spot-journal";
import { signSpotImage } from "./courses/spot-image";
import { spotEntryData } from "../shared/spotJournal";
const ctx = { req: { headers: {} }, res: { setHeader: () => {} } } as unknown as TrpcContext;
const holding = { kind: "holding" as const, symbol: "BTC", name: "", market: "加密货币", currency: "USD", average: "100", allocation: "", allocationBasis: "", thesis: "", status: "open" as const };
beforeEach(() => { mocks.role = "member"; mocks.authenticated = true; mocks.request.mockReset(); });
describe("spot investment journal", () => {
  it("requires a member session before reading", async () => {
    mocks.authenticated = false;
    await expect(spotJournalRouter.createCaller(ctx).list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("requests only published records for members", async () => {
    mocks.request.mockResolvedValue([]);
    await spotJournalRouter.createCaller(ctx).list();
    expect(mocks.request.mock.calls[0][0]).toContain("published=eq.true");
  });
  it("blocks members from listing drafts or changing records", async () => {
    const caller = spotJournalRouter.createCaller(ctx);
    await expect(caller.uploadImage({ base64: "aGVsbG8=" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.adminList()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.save({ data: holding, published: true })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.remove({ id: "71ab24a3-d9ef-4a08-b8be-666dfe55a34a" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("does not sign a draft image for members", async () => {
    mocks.request.mockResolvedValue([]);
    await expect(spotJournalRouter.createCaller(ctx).imageUrl({ id: "71ab24a3-d9ef-4a08-b8be-666dfe55a34a" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocks.request.mock.calls[0][0]).toContain("published=eq.true");
  });
  it("signs the attached image of a published operation for a member", async () => {
    const key = "spot-journal/00000000-0000-4000-8000-000000000000.png";
    mocks.request.mockResolvedValue([{ data: { kind: "operation", imageKey: key }, published: true }]);
    vi.mocked(signSpotImage).mockResolvedValue("https://example.test/image");
    const result = await spotJournalRouter.createCaller(ctx).imageUrl({ id: "71ab24a3-d9ef-4a08-b8be-666dfe55a34a" });
    expect(result.url).toBe("https://example.test/image");
    expect(signSpotImage).toHaveBeenCalledWith(key);
    expect(mocks.request.mock.calls[0][0]).toContain("published=eq.true");
  });
  it("allows an operation to carry an optional picture without exposing drafts", () => {
    const operation = { kind: "operation", symbol: "BTC", market: "加密", action: "减仓", occurredAt: "2026-12-25T06:03:00.000Z", currency: "USDT", price: "49500", quantity: "", adjustment: "", reason: "", reflection: "" };
    expect(spotEntryData.safeParse(operation).success).toBe(true);
    expect(spotEntryData.safeParse({ ...operation, quantity: "3成" }).success).toBe(true);
    expect(spotEntryData.safeParse({ ...operation, quantity: "0.5" }).success).toBe(true);
    expect(spotEntryData.safeParse({ ...operation, quantity: "字".repeat(161) }).success).toBe(false);
    expect(spotEntryData.safeParse({ ...operation, imageKey: "spot-journal/00000000-0000-4000-8000-000000000000.png" }).success).toBe(true);
    expect(spotEntryData.safeParse({ ...operation, imageKey: "other/private.pdf" }).success).toBe(false);
  });
  it("allows administrators to save a draft", async () => {
    mocks.role = "admin"; mocks.request.mockResolvedValue([{ id: "1" }]);
    await spotJournalRouter.createCaller(ctx).save({ data: holding, published: false });
    expect(mocks.request.mock.calls[0][1].body).toMatchObject({ published: false, kind: "holding" });
  });
  it("requires a clear allocation basis and valid amounts", () => {
    expect(spotEntryData.safeParse({ ...holding, allocation: "18" }).success).toBe(false);
    expect(spotEntryData.safeParse({ ...holding, allocation: "18", allocationBasis: "总现货组合" }).success).toBe(true);
    expect(spotEntryData.safeParse({ ...holding, average: "-2" }).success).toBe(false);
    expect(spotEntryData.safeParse({ kind: "review", month: "2026-13", returnRate: "3", scope: "总组合", notes: "" }).success).toBe(false);
  });
});
