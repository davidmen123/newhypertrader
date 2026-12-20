import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { lessons, liveLessons } from "./catalog.js";
import { storage } from "./json-storage.js";
import { COURSE_MATERIALS_BUCKET } from "./storage.js";
import { memberAuthEnabled, restPath, supabaseRequest } from "./supabase.js";

const path = COURSE_MATERIALS_BUCKET + "/library/catalog.json";
export const fileId = z
  .string()
  .trim()
  .regex(/^\d{6,32}$/, "请填写腾讯云数字 File ID");
export const fields = z.object({
  title: z.string().trim().min(1).max(200),
  fileID: fileId,
  kind: z.enum(["live", "series"]),
  topic: z.string().trim().max(60),
  broadcastDate: z.union([z.literal(""), z.string().date()]),
  published: z.boolean(),
});
const schema = z.object({
  revision: z.string(),
  items: z.array(
    fields.extend({
      id: z.string().regex(/^\d{2,6}$/),
      duration: z.number(),
      fps: z.number(),
      resolution: z.string(),
    })
  ),
});
type Library = z.infer<typeof schema>;
export type Entry = Library["items"][number];
export async function library(dates = false): Promise<Library> {
  if (memberAuthEnabled()) {
    const data = await storage(path, "GET", undefined, true);
    if (data) return schema.parse(data);
  }
  // Import the existing private dates on the first admin save.
  const rows =
    dates && memberAuthEnabled()
      ? await supabaseRequest<
          { lesson_id: string; broadcast_date: string | null }[]
        >(
          restPath("course_replay_dates", {
            select: "lesson_id,broadcast_date",
            limit: "1000",
          }),
          { admin: true }
        )
      : [];
  const saved = new Map(rows.map(r => [r.lesson_id, r.broadcast_date ?? ""]));
  return {
    revision: "",
    items: [
      ...lessons.map(x => ({
        ...x,
        kind: "series" as const,
        topic: "",
        broadcastDate: "",
        published: true,
      })),
      ...liveLessons.map(x => ({
        ...x,
        kind: "live" as const,
        broadcastDate: saved.get(x.id) ?? x.broadcastDate,
        published: true,
      })),
    ],
  };
}
export async function persist(current: Library) {
  const latest = await library();
  if (latest.revision !== current.revision)
    throw new TRPCError({
      code: "CONFLICT",
      message: "课程目录已更新，请刷新后重试",
    });
  const next = schema.parse({ ...current, revision: randomUUID() });
  await storage(path, current.revision ? "PUT" : "POST", next);
  return next;
}
