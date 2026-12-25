import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc.js";
import { courseAdminProcedure } from "../courses/procedures.js";
import { restPath, supabaseRequest } from "../courses/supabase.js";
import { type CommunityRow, communityContentSchema } from "../../shared/communityContent.js";

const table = "community_content";
async function current() {
  const rows = await supabaseRequest<CommunityRow[]>(restPath(table, { id: "eq.1", select: "*" }), { admin: true });
  if (!rows[0]) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "社群内容数据库尚未初始化" });
  return rows[0];
}
async function update(revision: number, values: Partial<CommunityRow>) {
  const rows = await supabaseRequest<CommunityRow[]>(restPath(table, { id: "eq.1", revision: `eq.${revision}` }), {
    admin: true, method: "PATCH", prefer: "return=representation", body: { ...values, revision: revision + 1, updated_at: new Date().toISOString() },
  });
  if (!rows.length) throw new TRPCError({ code: "CONFLICT", message: "内容已在其他位置修改，请刷新后重试" });
  return rows[0];
}
export const communityContentRouter = router({
  published: publicProcedure.query(async ({ ctx }) => {
    ctx.res.setHeader("Cache-Control", "no-store");
    return (await current()).published;
  }),
  admin: courseAdminProcedure.query(current),
  saveDraft: courseAdminProcedure.input(z.object({ revision: z.number().int().nonnegative(), content: communityContentSchema })).mutation(({ input }) =>
    update(input.revision, { draft: input.content })),
  publish: courseAdminProcedure.input(z.object({ revision: z.number().int().nonnegative() })).mutation(async ({ input }) => {
    const row = await current();
    if (row.revision !== input.revision) throw new TRPCError({ code: "CONFLICT", message: "内容已在其他位置修改，请刷新后重试" });
    return update(row.revision, { previous: row.published, published: row.draft });
  }),
  restore: courseAdminProcedure.input(z.object({ revision: z.number().int().nonnegative() })).mutation(async ({ input }) => {
    const row = await current();
    if (row.revision !== input.revision) throw new TRPCError({ code: "CONFLICT", message: "内容已在其他位置修改，请刷新后重试" });
    if (!row.previous) throw new TRPCError({ code: "BAD_REQUEST", message: "没有可恢复的上一版本" });
    return update(row.revision, { previous: row.published, published: row.previous, draft: row.previous });
  }),
});
