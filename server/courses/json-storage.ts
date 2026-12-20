import { TRPCError } from "@trpc/server";
import { elevatedAuthHeaders, supabaseConfig } from "./supabase.js";

const unavailable = () =>
  new TRPCError({
    code: "SERVICE_UNAVAILABLE",
    message: "课程数据暂时无法访问，请稍后重试",
  });
export async function storage(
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
      (res.status === 400 &&
        (data?.code === "NoSuchKey" ||
          /not found|does not exist/i.test(data?.message))))
  )
    return null;
  if (!res.ok || !data) throw unavailable();
  return data;
}
