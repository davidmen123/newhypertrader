import { parse, serialize } from "cookie";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "../_core/context.js";
import { findMember, isActiveMember } from "./members.js";
import { SupabaseResponseError, supabaseRequest } from "./supabase.js";

export type AuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string;
};
export type AuthSession = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: AuthUser;
};
function local(ctx: TrpcContext) {
  return (
    process.env.NODE_ENV === "development" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(String(ctx.req.headers.host ?? ""))
  );
}
function names(ctx: TrpcContext) {
  const prefix = local(ctx) ? "" : "__Host-";
  return {
    access: prefix + "course_access",
    refresh: prefix + "course_refresh",
  };
}
export function courseCookies(ctx: TrpcContext) {
  const cookies = parse(ctx.req.headers.cookie ?? "");
  const n = names(ctx);
  return { access: cookies[n.access], refresh: cookies[n.refresh] };
}
export function writeCourseSession(
  ctx: TrpcContext,
  session: AuthSession | null
) {
  const n = names(ctx);
  const options = {
    httpOnly: true,
    secure: !local(ctx),
    sameSite: "lax" as const,
    path: "/",
  };
  // Vercel uses Node ServerResponse, which does not provide Express res.cookie().
  const cookies = [
    serialize(n.access, session?.access_token ?? "", {
      ...options,
      maxAge: session ? Math.min(session.expires_in, 3600) : 0,
    }),
    serialize(n.refresh, session?.refresh_token ?? "", {
      ...options,
      maxAge: session ? 7 * 86400 : 0,
    }),
  ];
  const previous = ctx.res.getHeader?.("Set-Cookie");
  ctx.res.setHeader("Set-Cookie", [
    ...(Array.isArray(previous)
      ? previous.map(String)
      : previous
        ? [String(previous)]
        : []),
    ...cookies,
  ]);
  ctx.res.setHeader("Cache-Control", "private, no-store");
}
export function requireCourseOrigin(ctx: TrpcContext) {
  const allowed = new Set(
    (
      process.env.COURSE_APP_ORIGINS ??
      "https://www.pnlnote.com,https://pnlnote.com"
    )
      .split(",")
      .map(x => x.trim())
  );
  if (local(ctx)) {
    allowed.add("http://127.0.0.1:3100");
    allowed.add("http://localhost:3100");
  }
  if (!allowed.has(String(ctx.req.headers.origin ?? "")))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "请求来源无效，请从本站重新操作",
    });
}
export function requestIp(ctx: TrpcContext) {
  const raw = process.env.VERCEL
    ? ctx.req.headers["x-vercel-forwarded-for"]
    : undefined;
  return typeof raw === "string"
    ? raw.split(",")[0].trim()
    : (ctx.req.socket?.remoteAddress ?? "local");
}
// Share only simultaneous reads of the same access token. Never cache a
// completed authorization or share refresh-token rotation across responses.
const pendingChecks = new Map<string, ReturnType<typeof activeMemberForUser>>();

async function verifyAccess(token: string) {
  const pending = pendingChecks.get(token);
  if (pending) return pending;
  const check = supabaseRequest<AuthUser>("/auth/v1/user", { token }).then(activeMemberForUser);
  pendingChecks.set(token, check);
  try {
    return await check;
  } finally {
    pendingChecks.delete(token);
  }
}

// Validate with Supabase on the server, then read fresh membership. Never trust a client role/email.
export async function requireCourseMember(ctx: TrpcContext) {
  const tokens = courseCookies(ctx);
  if (!tokens.access && !tokens.refresh)
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "请先使用授权邮箱登录",
    });
  let user: AuthUser | undefined;
  if (tokens.access) {
    try {
      return await verifyAccess(tokens.access);
    } catch (error) {
      if (!(error instanceof SupabaseResponseError) || error.status !== 401)
        throw error;
    }
  }
  if (tokens.refresh) {
    try {
      const session = await supabaseRequest<AuthSession>(
        "/auth/v1/token?grant_type=refresh_token",
        { method: "POST", body: { refresh_token: tokens.refresh } }
      );
      user = await supabaseRequest<AuthUser>("/auth/v1/user", {
        token: session.access_token,
      });
      writeCourseSession(ctx, session);
    } catch (error) {
      if (!(error instanceof SupabaseResponseError)) throw error;
      writeCourseSession(ctx, null);
    }
  }
  return activeMemberForUser(user);
}

async function activeMemberForUser(user: AuthUser | undefined) {
  if (!user?.id || !user.email || !user.email_confirmed_at)
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "登录已过期，请重新验证邮箱",
    });
  const member = await findMember("auth_user_id", user.id);
  if (!isActiveMember(member) || member.email !== user.email.toLowerCase())
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "该邮箱未获授权、已到期或已被撤销",
    });
  return member;
}
