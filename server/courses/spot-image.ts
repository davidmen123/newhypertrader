import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { elevatedAuthHeaders, supabaseConfig } from "./supabase.js";
import { storage } from "./json-storage.js";
import { COURSE_MATERIALS_BUCKET } from "./storage.js";

const bucket = COURSE_MATERIALS_BUCKET;
export const MAX_SPOT_IMAGE_BYTES = 2 * 1024 * 1024;
export function decodeSpotImage(base64: string) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new TRPCError({ code: "BAD_REQUEST", message: "图片格式无效" });
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length || bytes.length > MAX_SPOT_IMAGE_BYTES || bytes.toString("base64") !== base64)
    throw new TRPCError({ code: "BAD_REQUEST", message: "图片大小不能超过 2 MB" });
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const webp = bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  if (!png && !jpg && !webp) throw new TRPCError({ code: "BAD_REQUEST", message: "仅支持 PNG、JPEG 和 WebP 图片" });
  return { bytes, ext: png ? "png" : jpg ? "jpg" : "webp", mime: png ? "image/png" : jpg ? "image/jpeg" : "image/webp" };
}
export async function uploadSpotImage(base64: string) {
  const { bytes, ext, mime } = decodeSpotImage(base64);
  const key = `spot-journal/${randomUUID()}.${ext}`;
  const config = supabaseConfig();
  const response = await fetch(`${config.url}/storage/v1/object/${bucket}/${key}`, {
    method: "POST", headers: { apikey: config.secret, ...elevatedAuthHeaders(config.secret), "Content-Type": mime },
    body: bytes, signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "图片上传失败，请稍后重试" });
  return key;
}
export async function signSpotImage(key: string) {
  const result = await storage(`sign/${bucket}/${key}`, "POST", { expiresIn: 120 });
  if (typeof result.signedURL !== "string" || !result.signedURL.startsWith("/object/"))
    throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "图片暂时无法显示" });
  return supabaseConfig().url + "/storage/v1" + result.signedURL;
}
