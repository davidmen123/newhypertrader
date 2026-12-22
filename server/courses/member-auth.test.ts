import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "../_core/context";
import { coursesRouter } from "../routers/courses";
import { hyperliquidRouter } from "../routers/hyperliquid";
const uid = "00000000-0000-4000-8000-000000000001";
const row = {
  id: "00000000-0000-4000-8000-000000000002",
  auth_user_id: uid,
  email: "member@example.test",
  member_number: "PNL-TEST",
  role: "member",
  expires_at: null,
  revoked_at: null,
  created_at: new Date().toISOString(),
};
let member: typeof row | undefined;
let requests: { path: string; body: any }[];
const user = {
  id: uid,
  email: row.email,
  email_confirmed_at: new Date().toISOString(),
};
function context(
  cookie = "__Host-course_access=valid",
  origin = "https://www.pnlnote.com"
) {
  return {
    isAdmin: true,
    user: null,
    req: {
      headers: { cookie, origin, host: "www.pnlnote.com" },
      socket: { remoteAddress: "127.0.0.1" },
    },
    res: { setHeader: vi.fn(), cookie: vi.fn() },
  } as unknown as TrpcContext;
}
beforeEach(() => {
  member = { ...row };
  requests = [];
  for (const [k, v] of Object.entries({
    COURSE_AUTH_ENABLED: "true",
    COURSES_TEST_ENABLED: "true",
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    SUPABASE_SECRET_KEY: "sb_secret_test",
  }))
    vi.stubEnv(k, v);
  let library: unknown;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const u = new URL(url),
        body = init.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ path: u.pathname, body });
      if (u.pathname.endsWith("/library/catalog.json")) {
        if (body) library = body;
        return library ? Response.json(library) : Response.json({code:"NoSuchKey"},{status:400});
      }
      if (u.hostname === "playvideo.qcloud.com") return Response.json({code:0,media:{basicInfo:{name:"test",duration:100.2}}});
      if (u.pathname === "/auth/v1/user") return Response.json(user);
      if (u.pathname === "/rest/v1/course_members")
        return Response.json(member ? [member] : []);
      if (u.pathname === "/rest/v1/rpc/course_take_rate_limit")
        return Response.json(true);
      if (u.pathname === "/auth/v1/otp") return Response.json({});
      if (u.pathname === "/auth/v1/verify")
        return Response.json({
          user,
          access_token: "private-access",
          refresh_token: "private-refresh",
          expires_in: 3600,
        });
      if (u.pathname === "/rest/v1/course_progress" || u.pathname === "/rest/v1/course_replay_dates") return Response.json([]);
      throw Error("Unexpected request");
    })
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("whitelist member security", () => {
  it("blocks direct reads of dashboard data before login", async () => {
    const caller = hyperliquidRouter.createCaller({ ...context(""), isAdmin: false });
    await expect(caller.balancePreview()).rejects.toMatchObject({code:"UNAUTHORIZED"});
    await expect(caller.accountOverview()).rejects.toMatchObject({code:"UNAUTHORIZED"});
    await expect(caller.pnlHistory({})).rejects.toMatchObject({code:"UNAUTHORIZED"});
    await expect(caller.positions()).rejects.toMatchObject({code:"UNAUTHORIZED"});
    expect(requests).toHaveLength(0);
  });
  it("coalesces simultaneous dashboard checks only for the same access token", async () => {
    const read = (token: string) => hyperliquidRouter.createCaller({
      ...context("__Host-course_access=" + token), isAdmin: false,
    }).accounts();
    await Promise.all([read("valid"), read("valid"), read("other")]);
    expect(requests.filter(r => r.path === "/auth/v1/user")).toHaveLength(2);
    await read("valid");
    expect(requests.filter(r => r.path === "/auth/v1/user")).toHaveLength(3);
  });
  it("shares one check per dashboard request and ignores course flags", async () => {
    Object.assign(member!, {access_live:false, access_series:false});
    const caller = hyperliquidRouter.createCaller({ ...context(), isAdmin:false });
    await Promise.all([caller.accounts(), caller.accounts()]);
    expect(requests.filter(r=>r.path==="/rest/v1/course_members")).toHaveLength(1);
    Object.assign(member!, {expires_at:"2020-01-01T00:00:00Z"});
    await expect(hyperliquidRouter.createCaller({...context(),isAdmin:false}).accounts()).rejects.toMatchObject({code:"FORBIDDEN"});
    Object.assign(member!, {expires_at:null, revoked_at:new Date().toISOString()});
    await expect(hyperliquidRouter.createCaller({...context(),isAdmin:false}).accounts()).rejects.toMatchObject({code:"FORBIDDEN"});
  });
  it("does not accept the old administrator key in email mode", async () => {
    await expect(
      coursesRouter.createCaller(context("")).catalog()
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(requests).toHaveLength(0);
  });
  it("rejects an invalid access token before reading membership", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error_code: "bad_jwt" }, { status: 401 })
      )
    );
    await expect(
      coursesRouter.createCaller(context()).catalog()
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it.each(["revoked", "expired", "absent"])(
    "rejects valid sessions whose membership is %s",
    async state => {
      if (state === "revoked")
        member!.revoked_at = new Date().toISOString() as any;
      if (state === "expired")
        member!.expires_at = "2020-01-01T00:00:00Z" as any;
      if (state === "absent") member = undefined;
      await expect(
        coursesRouter.createCaller(context()).playback({ lessonId: "01" })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  );
  it("rejects cross-origin OTP requests before sending any data", async () => {
    await expect(
      coursesRouter
        .createCaller(context("", "https://evil.test"))
        .members.sendCode({ email: row.email })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(requests).toHaveLength(0);
  });
  it("does not create users or send mail to unauthorized addresses", async () => {
    member = undefined;
    await coursesRouter
      .createCaller(context(""))
      .members.sendCode({ email: "outsider@example.test" });
    expect(requests.some(r => r.path.startsWith("/auth/"))).toBe(false);
  });
  it("sends OTP only with automatic account creation disabled", async () => {
    await coursesRouter
      .createCaller(context(""))
      .members.sendCode({ email: row.email });
    expect(requests.find(r => r.path === "/auth/v1/otp")?.body).toEqual({
      email: row.email,
      create_user: false,
    });
  });
  it("stores verified sessions in secure HttpOnly cookies and never returns tokens", async () => {
    const ctx = context("");
    const result = await coursesRouter
      .createCaller(ctx)
      .members.verifyCode({ email: row.email, code: "123456" });
    expect(JSON.stringify(result)).not.toMatch(
      /private-access|private-refresh/
    );
    expect(ctx.res.setHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      expect.arrayContaining([
        expect.stringMatching(
          /^__Host-course_access=private-access;.*HttpOnly; Secure; SameSite=Lax$/
        ),
        expect.stringMatching(/^__Host-course_refresh=private-refresh;/),
      ])
    );
  });
  it("rechecks membership after OTP verification to reject intervening revocations", async () => {
    const original = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, init) => {
        const r = await original(url, init);
        if (String(url).endsWith("/auth/v1/verify"))
          member!.revoked_at = new Date().toISOString() as any;
        return r;
      })
    );
    const ctx = context("");
    await expect(
      coursesRouter
        .createCaller(ctx)
        .members.verifyCode({ email: row.email, code: "123456" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(ctx.res.setHeader).not.toHaveBeenCalledWith(
      "Set-Cookie",
      expect.anything()
    );
  });
  it("limits resource editing to admins and downloads to entitled members", async () => {
    const api = coursesRouter.createCaller(context()).resources;
    await expect(api.upload({ lessonId: "01", ext: "pdf" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.save({ lessonId: "01", revision: "", items: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    Object.assign(member!, { access_series: false });
    await expect(api.list({ lessonId: "01" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.download({ lessonId: "01", id: uid })).rejects.toMatchObject({ code: "FORBIDDEN" });
    Object.assign(member!, { role: "admin" });
    await expect(api.save({ lessonId: "01", revision: "", items: [
      { id: uid, title: "unsafe", source: { kind: "link", url: "javascript:alert(1)" } }
    ] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("enforces each course entitlement on playback, materials and progress", async () => {
    Object.assign(member!, { access_live: true, access_series: false });
    const caller = coursesRouter.createCaller(context());
    await expect(caller.playback({ lessonId: "01" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.material({ lessonId: "01", kind: "vtt" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.testPlayback()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.members.saveProgress({ lessonId: "01", position: 10, completed: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const status = await caller.members.status();
    expect(status.member).toMatchObject({ accessLive: true, accessSeries: false });
    await expect(caller.members.setAccess({ id: row.id, accessLive: true, accessSeries: true })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("restricts viewing rankings to administrators and rejects unauthorized watch reports", async () => {
    const caller = coursesRouter.createCaller(context());
    await expect(caller.members.watchRanking()).rejects.toMatchObject({ code: "FORBIDDEN" });
    Object.assign(member!, { access_series: false });
    await expect(caller.members.recordWatch({ lessonId: "01", seconds: 15 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.members.recordWatch({ lessonId: "01", seconds: 301 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("publishes a private lesson, checks access, and preserves the ID across delisting", async () => {
    vi.stubEnv("TENCENT_VOD_PLAYBACK_KEY", "test");
    vi.stubEnv("TENCENT_PLAYER_LICENSE_URL", "https://example.test/license");
    vi.stubEnv("TENCENT_VOD_PLAYBACK_DOMAIN", "example.test");
    const caller = coursesRouter.createCaller(context());
    const input = {
      kind: "live" as const, fileID: "5001834830750130999", title: "新课",
      topic: "新专题", broadcastDate: "2030-01-01", published: true, revision: "",
    };
    await expect(caller.manage.save(input)).rejects.toMatchObject({code:"FORBIDDEN"});
    Object.assign(member!, {role:"admin"});
    const saved = await caller.manage.save(input);
    const item = saved.items.at(-1)!;
    expect(item.duration).toBe(101);
    await expect(caller.manage.save({...input,revision:saved.revision})).rejects.toMatchObject({code:"CONFLICT"});
    Object.assign(member!, {role:"member",access_live:false});
    const lessonId = item.id;
    await expect(caller.playback({lessonId})).rejects.toMatchObject({code:"FORBIDDEN"});
    Object.assign(member!, {access_live:true});
    const first = (await caller.catalog()).liveLessons[0];
    expect(first.id).toBe(lessonId);
    expect(first.broadcastDate).toBeNull();
    expect(first).not.toHaveProperty("fileID");
    expect((await caller.playback({lessonId})).fileID).toBe(input.fileID);
    Object.assign(member!, {role:"admin"});
    const hidden = await caller.manage.save({...item,revision:saved.revision,published:false});
    expect((await caller.catalog()).liveLessons.some(x=>x.id===lessonId)).toBe(false);
    await expect(caller.playback({lessonId})).rejects.toMatchObject({code:"NOT_FOUND"});
    await caller.manage.save({...item,revision:hidden.revision});
    expect((await caller.playback({lessonId})).fileID).toBe(input.fileID);
  });
  it("keeps replay dates and editing restricted to admins", async () => {
    const caller = coursesRouter.createCaller(context());
    const catalog = await caller.catalog();
    expect(catalog.liveLessons.every(item => item.broadcastDate === null)).toBe(true);
    await expect(caller.members.replayDates()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.members.setReplayDate({ lessonId: "122", date: "2026-12-06" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("prevents students from managing the whitelist even when the legacy owner flag is true", async () => {
    await expect(
      coursesRouter.createCaller(context()).members.list()
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("scopes progress to the verified user and clamps positions to the lesson duration", async () => {
    await coursesRouter.createCaller(context()).members.saveProgress({
      lessonId: "01",
      position: 99999,
      completed: false,
    });
    expect(
      requests.find(r => r.path === "/rest/v1/course_progress")?.body
    ).toMatchObject({ auth_user_id: uid, position: 4396, completed: false });
  });
  it("rejects progress for unpublished lessons", async () => {
    await expect(
      coursesRouter
        .createCaller(context())
        .members.saveProgress({ lessonId: "10", position: 1, completed: false })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("enforces shared rate limits before OTP delivery", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(false))
    );
    await expect(
      coursesRouter
        .createCaller(context(""))
        .members.sendCode({ email: row.email })
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});
