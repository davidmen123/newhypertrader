import { TRPCError } from "@trpc/server";
import { publicProcedure } from "./_core/trpc.js";
import { requireCourseMember } from "./courses/member-session.js";
import { memberAuthEnabled } from "./courses/supabase.js";

// One verification per HTTP request, including batched queries and token rotation.
const verified = new WeakMap<object, ReturnType<typeof requireCourseMember>>();

export const dashboardProcedure = publicProcedure.use(async ({ ctx, next }) => {
  ctx.res.setHeader("Cache-Control", "private, no-store");
  // The analytics back office retains its independent owner authentication.
  if (!ctx.isAdmin) {
    if (!memberAuthEnabled()) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "会员登录暂未启用" });
    }
    let check = verified.get(ctx.req);
    if (!check) {
      check = requireCourseMember(ctx);
      verified.set(ctx.req, check);
    }
    await check;
  }
  return next();
});
