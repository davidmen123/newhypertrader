import { TRPCError } from "@trpc/server";
import { publicProcedure } from "../_core/trpc.js";
import { memberAuthEnabled } from "./supabase.js";
import { requireCourseMember, requireCourseOrigin } from "./member-session.js";
import { requireCourseTest } from "./playback.js";
export const courseProcedure = publicProcedure.use(
  async ({ ctx, next, type }) => {
    if (memberAuthEnabled()) {
      ctx.res.setHeader("Cache-Control", "private, no-store");
      if (type === "mutation") requireCourseOrigin(ctx);
      const courseMember = await requireCourseMember(ctx);
      return next({ ctx: { ...ctx, courseMember } });
    }
    requireCourseTest();
    if (!ctx.isAdmin)
      throw new TRPCError({ code: "UNAUTHORIZED", message: "需要管理口令" });
    ctx.res.setHeader("Cache-Control", "private, no-store");
    return next({ ctx: { ...ctx, courseMember: undefined } });
  }
);
export const memberProcedure = publicProcedure.use(
  async ({ ctx, next, type }) => {
    ctx.res.setHeader("Cache-Control", "private, no-store");
    if (!memberAuthEnabled())
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "邮箱登录尚未启用",
      });
    if (type === "mutation") requireCourseOrigin(ctx);
    return next({
      ctx: { ...ctx, courseMember: await requireCourseMember(ctx) },
    });
  }
);
export const courseAdminProcedure = memberProcedure.use(({ ctx, next }) => {
  if (ctx.courseMember.role !== "admin")
    throw new TRPCError({ code: "FORBIDDEN", message: "需要课程管理员权限" });
  return next({ ctx });
});
