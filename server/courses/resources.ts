import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "../_core/trpc.js";
import { courseAdminProcedure, memberProcedure } from "./procedures.js";
import { requireLessonAccess } from "./entitlements.js";
import { COURSE_MATERIALS_BUCKET as bucket } from "./storage.js";
import { elevatedAuthHeaders, supabaseConfig } from "./supabase.js";

const lesson = z.object({ lessonId: z.string().regex(/^\d{2,6}$/) });
const extension = z.enum([
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "html",
  "htm",
  "xlsx",
  "xls",
  "txt",
  "md",
]);
const resource = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(150),
  source: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("link"),
      url: z
        .string()
        .trim()
        .max(2048)
        .url()
        .regex(/^https?:\/\//i),
    }),
    z.object({ kind: z.literal("file"), ext: extension }),
  ]),
});
const manifest = z.object({
  revision: z.string(),
  items: z.array(resource).max(50),
});
const pathFor = (lessonId: string) => bucket + "/resources/" + lessonId + "/";
const unavailable = () =>
  new TRPCError({
    code: "SERVICE_UNAVAILABLE",
    message: "课程资料暂时无法访问，请稍后重试",
  });
async function storage(
  path: string,
  method = "GET",
  body?: unknown,
  missing = false
) {
  const { url, secret } = supabaseConfig();
  const res = await fetch(url + "/storage/v1/object/" + path, {
    method,
    headers: {
      apikey: secret,
      ...elevatedAuthHeaders(secret),
      "Content-Type": "application/json",
      ...(method === "PUT" ? { "cache-control": "no-store" } : {}),
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw unavailable();
  });
  const data = await res.json().catch(() => null);
  if (
    missing &&
    (res.status === 404 ||
      (res.status === 400 && (data?.code === "NoSuchKey" ||
        /not found|does not exist/i.test(data?.message))))
  )
    return null;
  if (!res.ok || !data) throw unavailable();
  return data;
}
async function read(id: string) {
  const data = await storage(
    pathFor(id) + "index.json",
    "GET",
    undefined,
    true
  );
  return manifest.parse(data ?? { revision: "", items: [] });
}
function signed(path: string) {
  if (!path?.startsWith("/object/")) throw unavailable();
  return supabaseConfig().url + "/storage/v1" + path;
}
export const resourcesRouter = router({
  list: memberProcedure.input(lesson).query(({ ctx, input }) => {
    requireLessonAccess(ctx.courseMember, input.lessonId);
    return read(input.lessonId);
  }),
  upload: courseAdminProcedure
    .input(lesson.extend({ ext: extension }))
    .mutation(async ({ ctx, input }) => {
      requireLessonAccess(ctx.courseMember, input.lessonId);
      const id = randomUUID();
      const result = await storage(
        "upload/sign/" + pathFor(input.lessonId) + id + "." + input.ext,
        "POST",
        {}
      );
      return { id, url: signed(result.url) };
    }),
  save: courseAdminProcedure
    .input(lesson.merge(manifest))
    .mutation(async ({ ctx, input }) => {
      const { lessonId, items, revision } = input;
      requireLessonAccess(ctx.courseMember, lessonId);
      const previous = await read(lessonId);
      if (previous.revision !== revision)
        throw new TRPCError({
          code: "CONFLICT",
          message: "资料已被其他窗口修改，请刷新后重新编辑",
        });
      const base = pathFor(lessonId);
      for (const { id, source } of items) {
        if (
          source.kind === "file" &&
          !previous.items.some(
            i =>
              i.id === id &&
              i.source.kind === "file" &&
              i.source.ext === source.ext
          )
        )
          await storage("info/" + base + id + "." + source.ext);
      }
      const next = { revision: randomUUID(), items };
      await storage(base + "index.json", revision ? "PUT" : "POST", next);
      return next;
    }),
  download: memberProcedure
    .input(lesson.extend({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      requireLessonAccess(ctx.courseMember, input.lessonId);
      const item = (await read(input.lessonId)).items.find(
        i => i.id === input.id
      );
      if (!item || item.source.kind !== "file")
        throw new TRPCError({ code: "NOT_FOUND", message: "资料已下架" });
      const ext = item.source.ext;
      const result = await storage(
        "sign/" + pathFor(input.lessonId) + item.id + "." + ext,
        "POST",
        { expiresIn: 120 }
      );
      const url = new URL(signed(result.signedURL));
      url.searchParams.set(
        "download",
        item.title.replace(/[\\/\r\n]/g, "_") + "." + ext
      );
      return url.href;
    }),
});
