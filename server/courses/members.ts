import { createHmac } from "node:crypto";
import { TRPCError } from "@trpc/server";
import {
  SupabaseResponseError,
  restPath,
  supabaseConfig,
  supabaseRequest,
} from "./supabase.js";

export type CourseMember = {
  id: string;
  auth_user_id: string;
  email: string;
  member_number: string;
  role: "admin" | "member";
  access_live?: boolean;
  access_series?: boolean;
  joined_on?: string | null;
  wechat_name?: string | null;
  member_kind?: "regular" | "gift";
  admin_note?: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
};
export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}
export function isActiveMember(
  member: CourseMember | undefined,
  now = Date.now()
): member is CourseMember {
  return Boolean(
    member &&
      !member.revoked_at &&
      (!member.expires_at || Date.parse(member.expires_at) > now)
  );
}
export function publicMember(member: CourseMember) {
  const [name, domain] = member.email.split("@");
  return {
    id: member.id,
    maskedEmail: `${name.slice(0, 2)}***@${domain}`,
    memberNumber: member.member_number,
    role: member.role,
    expiresAt: member.expires_at,
    accessLive: member.role === "admin" || member.access_live !== false,
    accessSeries: member.role === "admin" || member.access_series !== false,
  };
}
export async function findMember(
  field: "email" | "auth_user_id",
  value: string
) {
  const rows = await supabaseRequest<CourseMember[]>(
    restPath("course_members", {
      [field]: `eq.${value}`,
      select: "*",
      limit: "1",
    }),
    { admin: true }
  );
  return rows[0];
}
export async function rateLimit(
  kind: string,
  identifier: string,
  seconds: number,
  max: number
) {
  const digest = createHmac("sha256", supabaseConfig().secret)
    .update(identifier)
    .digest("hex");
  const allowed = await supabaseRequest<boolean>(
    "/rest/v1/rpc/course_take_rate_limit",
    {
      admin: true,
      method: "POST",
      body: { p_key: `${kind}:${digest}`, p_seconds: seconds, p_max: max },
    }
  );
  if (!allowed)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "请求过于频繁，请稍后重试",
    });
}
export async function audit(actor: string, action: string, target?: string) {
  await supabaseRequest("/rest/v1/course_access_audit", {
    admin: true,
    method: "POST",
    body: { actor_id: actor, action, target_id: target ?? null },
  });
}
export async function grantMember(
  email: string,
  expiresAt: string | null,
  actor: CourseMember,
  access: { live: boolean; series: boolean },
  joinedOn: string | null,
  wechatName: string | null,
  memberKind: "regular" | "gift",
  adminNote: string | null
) {
  email = normalizeEmail(email);
  const existing = await findMember("email", email);
  if (existing?.role === "admin")
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "此入口不能修改管理员授权",
    });
  let userId: string | undefined = existing?.auth_user_id;
  if (!userId) {
    try {
      const user = await supabaseRequest<{ id: string }>(
        "/auth/v1/admin/users",
        { admin: true, method: "POST", body: { email, email_confirm: true } }
      );
      userId = user.id;
    } catch (error) {
      if (
        !(error instanceof SupabaseResponseError) ||
        ![
          "email_exists",
          "email_address_not_authorized",
          "user_already_exists",
        ].includes(error.code)
      )
        throw error;
      // An account may already exist without a membership. Account existence never grants course access.
      for (let page = 1; page <= 10 && !userId; page++) {
        const result = await supabaseRequest<{
          users: { id: string; email: string }[];
        }>(`/auth/v1/admin/users?page=${page}&per_page=1000`, { admin: true });
        userId = result.users.find(
          user => normalizeEmail(user.email) === email
        )?.id;
        if (result.users.length < 1000) break;
      }
      if (!userId)
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "账号创建失败，请检查 Supabase 用户设置后重试",
        });
    }
  }
  const rows = await supabaseRequest<CourseMember[]>(
    restPath(
      "course_members",
      existing ? { id: `eq.${existing.id}`, role: "eq.member" } : {}
    ),
    {
      admin: true,
      method: existing ? "PATCH" : "POST",
      prefer: "return=representation",
      body: existing
        ? { member_kind: memberKind, admin_note: adminNote, wechat_name: wechatName ?? existing.wechat_name ?? null, joined_on: joinedOn ?? existing.joined_on ?? null, expires_at: expiresAt, revoked_at: null, access_live: access.live, access_series: access.series }
        : {
            email,
            auth_user_id: userId,
            role: "member",
            member_kind: memberKind,
            admin_note: adminNote,
            wechat_name: wechatName,
            joined_on: joinedOn,
            expires_at: expiresAt,
            access_live: access.live,
            access_series: access.series,
          },
    }
  );
  if (!rows[0])
    throw new TRPCError({
      code: "CONFLICT",
      message: "授权状态已变化，请重新载入",
    });
  await audit(
    actor.auth_user_id,
    existing ? "membership_renewed" : "membership_added",
    rows[0].id
  );
  return rows[0];
}
