import { TRPCError } from "@trpc/server";

export class SupabaseResponseError extends Error {
  public status: number;
  public code: string;
  constructor(status: number, code: string) {
    super("Supabase request rejected");
    this.status = status;
    this.code = code;
  }
}
export function memberAuthEnabled() {
  return process.env.COURSE_AUTH_ENABLED === "true";
}
// Legacy anon/service_role keys are JWTs and must also be sent as a Bearer
// token. New publishable/secret keys (sb_...) are opaque API keys and must
// only go on the apikey header — never as a Bearer token.
export function elevatedAuthHeaders(key: string): Record<string, string> {
  return key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` };
}
export function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (
    !url ||
    !publishable ||
    !secret ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)
  ) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "会员登录服务尚未配置完成",
    });
  }
  return { url, publishable, secret };
}
// Official Supabase Auth / PostgREST interfaces. Never serialize request headers or responses to logs.
export async function supabaseRequest<T>(
  route: string,
  options: {
    method?: string;
    body?: unknown;
    admin?: boolean;
    token?: string;
    prefer?: string;
  } = {}
): Promise<T> {
  const config = supabaseConfig();
  const key = options.admin ? config.secret : config.publishable;
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.admin) Object.assign(headers, elevatedAuthHeaders(key));
  if (options.prefer) headers.Prefer = options.prefer;
  let response: Response;
  try {
    response = await fetch(config.url + route, {
      method: options.method ?? "GET",
      headers,
      cache: "no-store",
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "会员服务连接失败，请稍后重试",
    });
  }
  const data =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok)
    throw new SupabaseResponseError(
      response.status,
      String(data?.error_code ?? data?.code ?? "unknown")
    );
  return data as T;
}
export function restPath(table: string, params: Record<string, string> = {}) {
  return `/rest/v1/${table}?${new URLSearchParams(params)}`;
}
