import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc.js";
import {
  courseAdminProcedure,
  memberProcedure,
} from "../courses/procedures.js";
import {
  SupabaseResponseError,
  memberAuthEnabled,
  restPath,
  supabaseRequest,
} from "../courses/supabase.js";
import {
  type CourseMember,
  audit,
  findMember,
  grantMember,
  isActiveMember,
  normalizeEmail,
  publicMember,
  rateLimit,
} from "../courses/members.js";
import {
  type AuthSession,
  courseCookies,
  requestIp,
  requireCourseMember,
  requireCourseOrigin,
  writeCourseSession,
} from "../courses/member-session.js";
import { requireLessonAccess } from "../courses/entitlements.js";
import { allLessons, liveLessons } from "../courses/catalog.js";
const email = z.string().trim().email().max(254).transform(normalizeEmail);
const expiration = z
  .string()
  .datetime()
  .nullable()
  .refine(v => !v || Date.parse(v) > Date.now(), "有效期必须晚于当前时间");
const authProcedure = publicProcedure.use(({ ctx, next }) => {
  ctx.res.setHeader("Cache-Control", "private, no-store");
  if (!memberAuthEnabled())
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "邮箱登录尚未启用",
    });
  requireCourseOrigin(ctx);
  return next({ ctx });
});
export const courseMembersRouter = router({
  status: publicProcedure.query(async ({ ctx }) => {
    ctx.res.setHeader("Cache-Control", "private, no-store");
    if (!memberAuthEnabled()) return { mode: "preview" as const, member: null };
    try {
      return {
        mode: "email" as const,
        member: publicMember(await requireCourseMember(ctx)),
      };
    } catch (error) {
      if (
        error instanceof TRPCError &&
        ["UNAUTHORIZED", "FORBIDDEN"].includes(error.code)
      )
        return { mode: "email" as const, member: null };
      throw error;
    }
  }),
  sendCode: authProcedure
    .input(z.object({ email }))
    .mutation(async ({ ctx, input }) => {
      await rateLimit("send-ip", requestIp(ctx), 600, 10);
      await rateLimit("send-email", input.email, 60, 1);
      const member = await findMember("email", input.email);
      if (isActiveMember(member)) {
        try {
          await supabaseRequest("/auth/v1/otp", {
            method: "POST",
            body: { email: input.email, create_user: false },
          });
        } catch (error) {
          if (error instanceof SupabaseResponseError)
            throw new TRPCError({
              code: "SERVICE_UNAVAILABLE",
              message: "验证码暂时无法发送，请联系管理员检查邮件配置",
            });
          throw error;
        }
      }
      return {
        message: "如该邮箱已获授权，验证码将发送至邮箱。请同时检查垃圾邮件。",
      };
    }),
  verifyCode: authProcedure
    .input(z.object({ email, code: z.string().regex(/^\d{6}$/) }))
    .mutation(async ({ ctx, input }) => {
      await rateLimit("verify-ip", requestIp(ctx), 600, 30);
      await rateLimit("verify-email", input.email, 600, 5);
      const member = await findMember("email", input.email);
      const invalid = () =>
        new TRPCError({
          code: "UNAUTHORIZED",
          message: "验证码无效、已过期或邮箱未获授权",
        });
      if (!isActiveMember(member)) throw invalid();
      let session: AuthSession;
      try {
        session = await supabaseRequest<AuthSession>("/auth/v1/verify", {
          method: "POST",
          body: { email: input.email, token: input.code, type: "email" },
        });
      } catch (error) {
        if (error instanceof SupabaseResponseError) throw invalid();
        throw error;
      }
      if (
        session.user.id !== member.auth_user_id ||
        normalizeEmail(session.user.email ?? "") !== input.email ||
        !session.user.email_confirmed_at
      )
        throw invalid();
      const fresh = await findMember("auth_user_id", session.user.id);
      if (!isActiveMember(fresh) || fresh.email !== input.email)
        throw invalid();
      writeCourseSession(ctx, session);
      return publicMember(fresh);
    }),
  logout: authProcedure.mutation(async ({ ctx }) => {
    const { access } = courseCookies(ctx);
    writeCourseSession(ctx, null);
    if (access) {
      try {
        await supabaseRequest("/auth/v1/logout?scope=local", {
          method: "POST",
          token: access,
        });
      } catch {
        /* Local cookies are cleared even if the remote session has expired. */
      }
    }
    return { ok: true };
  }),
  list: courseAdminProcedure.query(() =>
    supabaseRequest<CourseMember[]>(
      restPath("course_members", {
        select: "*",
        order: "created_at.desc",
        limit: "1000",
      }),
      { admin: true }
    )
  ),
  grant: courseAdminProcedure
    .input(
      z.object({
        emails: z.array(email).min(1).max(5),
        expiresAt: expiration,
        joinedOn: z.string().date().nullable(),
        wechatName: z.string().trim().max(100).nullable(),
        memberKind: z.enum(["regular", "gift"]),
        adminNote: z.string().trim().max(500).nullable(),
        accessLive: z.boolean(),
        accessSeries: z.boolean(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const results: { email: string; ok: boolean; message?: string }[] = [];
      for (const address of Array.from(new Set(input.emails))) {
        try {
          await grantMember(address, input.expiresAt, ctx.courseMember, { live: input.accessLive, series: input.accessSeries }, input.joinedOn, input.wechatName, input.memberKind, input.adminNote);
          results.push({ email: address, ok: true });
        } catch {
          results.push({
            email: address,
            ok: false,
            message: "授权失败，请检查邮箱或管理员身份后重试",
          });
        }
      }
      return results;
    }),
  setDates: courseAdminProcedure
    .input(z.object({ id: z.string().uuid(), joinedOn: z.string().date().nullable(), wechatName: z.string().trim().max(100).nullable(), memberKind: z.enum(["regular", "gift"]), adminNote: z.string().trim().max(500).nullable(), expiresAt: expiration }))
    .mutation(async ({ ctx, input }) => {
      const rows = await supabaseRequest<CourseMember[]>(restPath("course_members", { id: `eq.${input.id}`, role: "eq.member" }), { admin: true, method: "PATCH", prefer: "return=representation", body: { joined_on: input.joinedOn, wechat_name: input.wechatName, member_kind: input.memberKind, admin_note: input.adminNote, expires_at: input.expiresAt } });
      if (!rows[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "学员不存在或不能修改管理员" });
      await audit(ctx.courseMember.auth_user_id, "membership_dates_changed", input.id);
      return { ok: true };
    }),
  setAccess: courseAdminProcedure
    .input(z.object({ id: z.string().uuid(), accessLive: z.boolean(), accessSeries: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const rows = await supabaseRequest<CourseMember[]>(restPath("course_members", { id: `eq.${input.id}`, role: "eq.member" }), {
        admin: true, method: "PATCH", prefer: "return=representation", body: { access_live: input.accessLive, access_series: input.accessSeries },
      });
      if (!rows[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "学员不存在或不能修改管理员" });
      await audit(ctx.courseMember.auth_user_id, "course_access_changed", input.id);
      return { ok: true };
    }),
  revoke: courseAdminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      // Role predicate also prevents a concurrent change from revoking an administrator.
      const rows = await supabaseRequest<CourseMember[]>(
        restPath("course_members", { id: `eq.${input.id}`, role: "eq.member" }),
        {
          admin: true,
          method: "PATCH",
          prefer: "return=representation",
          body: { revoked_at: new Date().toISOString() },
        }
      );
      if (!rows[0])
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "学员不存在或不能撤销管理员",
        });
      await audit(
        ctx.courseMember.auth_user_id,
        "membership_revoked",
        input.id
      );
      return { ok: true };
    }),
  replayDates: courseAdminProcedure.query(async () => {
    const rows = await supabaseRequest<{ lesson_id: string; broadcast_date: string | null }[]>(restPath("course_replay_dates", { select: "lesson_id,broadcast_date", limit: "1000" }), { admin: true });
    const dates = new Map(rows.map(row => [row.lesson_id, row.broadcast_date]));
    return liveLessons.map(item => ({ id: item.id, title: item.title, date: dates.has(item.id) ? dates.get(item.id) ?? null : item.broadcastDate || null }));
  }),
  setReplayDate: courseAdminProcedure.input(z.object({ lessonId: z.string(), date: z.string().date().nullable() })).mutation(async ({ ctx, input }) => {
    if (!liveLessons.some(item => item.id === input.lessonId)) throw new TRPCError({ code: "NOT_FOUND", message: "回放不存在" });
    await supabaseRequest(restPath("course_replay_dates", { on_conflict: "lesson_id" }), { admin: true, method: "POST", prefer: "resolution=merge-duplicates", body: { lesson_id: input.lessonId, broadcast_date: input.date, updated_at: new Date().toISOString() } });
    await audit(ctx.courseMember.auth_user_id, "replay_date_changed");
    return { ok: true };
  }),
  watchRanking: courseAdminProcedure.query(async () => {
    async function readAll<T>(table: string, select: string): Promise<T[]> {
      const result: T[] = [];
      for (let offset = 0; ; offset += 1000) {
        const page = await supabaseRequest<T[]>(restPath(table, { select, order: table === "course_members" ? "id.asc" : "auth_user_id.asc,lesson_id.asc", limit: "1000", offset: String(offset) }), { admin: true });
        result.push(...page);
        if (page.length < 1000) return result;
      }
    }
    const [members, stats] = await Promise.all([
      readAll<CourseMember>("course_members", "*"),
      readAll<{ auth_user_id: string; lesson_id: string; watched_seconds: number }>("course_watch_stats", "auth_user_id,lesson_id,watched_seconds"),
    ]);
    return members.filter(m => m.role !== "admin").map(m => {
      const items = stats.filter(s => s.auth_user_id === m.auth_user_id && s.watched_seconds > 0);
      return { id: m.id, email: m.email, wechatName: m.wechat_name ?? null, videos: items.length, seconds: items.reduce((sum, item) => sum + Number(item.watched_seconds), 0) };
    }).filter(m => m.videos > 0).sort((a, b) => b.videos - a.videos || b.seconds - a.seconds);
  }),
  recordWatch: memberProcedure.input(z.object({ lessonId: z.string().regex(/^\d{2,6}$/), seconds: z.number().int().min(1).max(300) })).mutation(async ({ ctx, input }) => {
    const lesson = allLessons.find(l => l.id === input.lessonId && l.fileID);
    if (!lesson) throw new TRPCError({ code: "NOT_FOUND", message: "课程尚未开放" });
    requireLessonAccess(ctx.courseMember, input.lessonId);
    await supabaseRequest("/rest/v1/rpc/course_add_watch_time", { admin: true, method: "POST", body: { p_user: ctx.courseMember.auth_user_id, p_lesson: input.lessonId, p_seconds: input.seconds } });
    return { ok: true };
  }),
  progress: memberProcedure.query(async ({ ctx }) => {
    const rows = await supabaseRequest<
      { lesson_id: string; position: number; completed: boolean }[]
    >(
      restPath("course_progress", {
        auth_user_id: `eq.${ctx.courseMember.auth_user_id}`,
        select: "lesson_id,position,completed",
      }),
      { admin: true }
    );
    return Object.fromEntries(
      rows.map(r => [
        r.lesson_id,
        { position: r.position, completed: r.completed },
      ])
    );
  }),
  saveProgress: memberProcedure
    .input(
      z.object({
        lessonId: z.string(),
        position: z.number().finite().nonnegative(),
        completed: z.boolean(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const lesson = allLessons.find(l => l.id === input.lessonId && l.fileID);
      if (!lesson)
        throw new TRPCError({ code: "NOT_FOUND", message: "课程尚未开放" });
      requireLessonAccess(ctx.courseMember, input.lessonId);
      await supabaseRequest(
        restPath("course_progress", { on_conflict: "auth_user_id,lesson_id" }),
        {
          admin: true,
          method: "POST",
          prefer: "resolution=merge-duplicates",
          body: {
            auth_user_id: ctx.courseMember.auth_user_id,
            lesson_id: lesson.id,
            position: Math.min(input.position, lesson.duration || 86400),
            completed: input.completed,
            updated_at: new Date().toISOString(),
          },
        }
      );
      return { ok: true };
    }),
});
