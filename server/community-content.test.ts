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
import { communityContentRouter } from "./routers/community-content";
import { communityFields } from "../shared/communityContent";
const ctx = { req: { headers: {} }, res: { setHeader: () => {} } } as unknown as TrpcContext;
const entry = communityFields[0];
const draft = { [entry.zh]: { zh: "草稿", en: "Draft" } };
const published = { [entry.zh]: { zh: "公开", en: "Published" } };
beforeEach(() => { mocks.role = "member"; mocks.authenticated = true; mocks.request.mockReset(); });
describe("community content", () => {
  it("public response contains only published content", async () => {
    mocks.request.mockResolvedValue([{ id: 1, draft, published, previous: null, revision: 3 }]);
    expect(await communityContentRouter.createCaller(ctx).published()).toEqual(published);
  });
  it("rejects member access to drafts and publishing", async () => {
    const caller = communityContentRouter.createCaller(ctx);
    await expect(caller.admin()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.saveDraft({ revision: 0, content: draft })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.publish({ revision: 0 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("rejects guest access to drafts", async () => {
    mocks.authenticated = false;
    await expect(communityContentRouter.createCaller(ctx).admin()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("rejects stale publication without writing", async () => {
    mocks.role = "admin"; mocks.request.mockResolvedValue([{ id: 1, draft, published, previous: null, revision: 3 }]);
    await expect(communityContentRouter.createCaller(ctx).publish({ revision: 2 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
  it("publishes draft and preserves previous content", async () => {
    mocks.role = "admin";
    mocks.request.mockResolvedValueOnce([{ id: 1, draft, published, previous: null, revision: 3 }]).mockResolvedValueOnce([{ id: 1 }]);
    await communityContentRouter.createCaller(ctx).publish({ revision: 3 });
    expect(mocks.request.mock.calls[1][1].body).toMatchObject({ previous: published, published: draft, revision: 4 });
  });
});
