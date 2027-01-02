import { TRPCError } from "@trpc/server";
import { signSpotImage, uploadSpotImage } from "../courses/spot-image.js";
import { z } from "zod";
import { router } from "../_core/trpc.js";
import { courseAdminProcedure, memberProcedure } from "../courses/procedures.js";
import { restPath, supabaseRequest } from "../courses/supabase.js";
import { type SpotRecord, spotSaveInput } from "../../shared/spotJournal.js";

const table = "spot_journal";
export const spotJournalRouter = router({
  list: memberProcedure.query(async () => {
    return supabaseRequest<SpotRecord[]>(restPath(table, {
      select: "id,kind,data,published,created_at,updated_at",
      published: "eq.true", order: "updated_at.desc", limit: "1000",
    }), { admin: true });
  }),
  adminList: courseAdminProcedure.query(async () => {
    return supabaseRequest<SpotRecord[]>(restPath(table, {
      select: "id,kind,data,published,created_at,updated_at", order: "updated_at.desc", limit: "1000",
    }), { admin: true });
  }),
  save: courseAdminProcedure.input(spotSaveInput).mutation(async ({ input }) => {
    const { id, data, published } = input;
    const rows = await supabaseRequest<SpotRecord[]>(
      restPath(table, id ? { id: `eq.${id}`, kind: `eq.${data.kind}` } : {}),
      { admin: true, method: id ? "PATCH" : "POST", prefer: "return=representation",
        body: { kind: data.kind, data, published, updated_at: new Date().toISOString() } }
    );
    if (rows.length !== 1) throw new TRPCError({ code: "NOT_FOUND", message: "记录不存在或类型已变更" });
    return rows[0];
  }),
  uploadImage: courseAdminProcedure.input(z.object({ base64: z.string().max(2_800_000) })).mutation(async ({ input }) => ({ key: await uploadSpotImage(input.base64) })),
  imageUrl: memberProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ input, ctx }) => {
    const params: Record<string, string> = { id: `eq.${input.id}`, select: "data,published" };
    if (ctx.courseMember.role !== "admin") params.published = "eq.true";
    const rows = await supabaseRequest<SpotRecord[]>(restPath(table, params), { admin: true });
    const item = rows[0];
    const key = item?.data.kind === "image" || item?.data.kind === "operation" ? item.data.imageKey : undefined;
    if (!key) throw new TRPCError({ code: "NOT_FOUND", message: "图片不存在或尚未发布" });
    return { url: await signSpotImage(key) };
  }),
  remove: courseAdminProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ input }) => {
    const rows = await supabaseRequest<SpotRecord[]>(restPath(table, { id: `eq.${input.id}` }),
      { admin: true, method: "DELETE", prefer: "return=representation" });
    if (rows.length !== 1) throw new TRPCError({ code: "NOT_FOUND", message: "记录不存在" });
    return { ok: true };
  }),
});
