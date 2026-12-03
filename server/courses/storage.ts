import { TRPCError } from "@trpc/server";
import { elevatedAuthHeaders, supabaseConfig } from "./supabase.js";

export const COURSE_MATERIALS_BUCKET = "course-materials";
export const MAX_MATERIAL_BYTES = 1024 * 1024;

/**
 * Which backend serves course materials. Production (Vercel Serverless) always
 * reads from the private Supabase Storage bucket; local development keeps the
 * existing filesystem read from `private-courses/`. Set the variable to
 * `storage` or `local` to override the environment-based default (used by tests
 * and for local storage QA).
 */
export function useStorageBackend(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  switch (env.COURSE_MATERIALS_STORAGE) {
    case "storage":
      return true;
    case "local":
      return false;
    default:
      return env.NODE_ENV === "production";
  }
}

export type MaterialObject = { content: string; byteLength: number };

const unavailable = () =>
  new TRPCError({
    code: "SERVICE_UNAVAILABLE",
    message: "课件服务暂时不可用，请稍后重试",
  });

/**
 * Download one course material object from the private bucket using the
 * server-side secret key. Returns null when the object does not exist so the
 * caller can degrade to "待更新"; throws on auth failures, network errors and
 * oversized files so those are never mistaken for missing content.
 */
export async function downloadMaterial(
  lessonId: string,
  kind: "vtt" | "md"
): Promise<MaterialObject | null> {
  const config = supabaseConfig();
  // lessonId is validated by the caller against the catalog (^\d{2,6}$); keep a
  // second guard here so a future caller can never escape the lessons/ prefix.
  if (!/^\d{2,6}$/.test(lessonId)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "课程不存在或尚未更新" });
  }
  const key = `lessons/${lessonId}.${kind}`;
  const url = `${config.url}/storage/v1/object/${COURSE_MATERIALS_BUCKET}/${key}`;

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { apikey: config.secret, ...elevatedAuthHeaders(config.secret) },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw unavailable();
  }

  if (response.status === 404) return null;
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    // Supabase reports missing private objects as either 404 or 400 with a
    // "not found" message depending on the storage version.
    if (response.status === 400 && /not\s+found|not\s+exist/i.test(text)) {
      return null;
    }
    throw unavailable();
  }

  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_MATERIAL_BYTES) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "课件格式或大小不符合要求，请检查文件",
    });
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await response.arrayBuffer();
  } catch {
    throw unavailable();
  }
  if (buffer.byteLength > MAX_MATERIAL_BYTES) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "课件格式或大小不符合要求，请检查文件",
    });
  }
  return {
    content: new TextDecoder().decode(buffer),
    byteLength: buffer.byteLength,
  };
}
