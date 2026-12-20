const day = 86_400_000;

export function memberExpiry(
  member: { role: string; revoked_at: string | null; expires_at: string | null },
  now: number
) {
  const remaining = member.expires_at ? Date.parse(member.expires_at) - now : Infinity;
  const status = member.revoked_at ? "revoked" : remaining <= 0 ? "expired" : "active";
  const expiring = member.role === "member" && status === "active" && remaining < 30 * day;
  const urgent = expiring && remaining <= 7 * day;
  const days = Math.ceil(remaining / day);
  const label = status === "revoked" ? "已撤销"
    : status === "expired" ? "已过期"
    : member.role === "admin" ? "管理员"
    : !expiring ? "在期"
    : remaining < day ? "不足 1 天"
    : days === 30 ? "不足 30 天"
    : `剩余 ${days} 天`;
  return { status, remaining, expiring, urgent, label };
}
