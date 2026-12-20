import { TRPCError } from "@trpc/server";
import { library } from "./library.js";
import type { CourseMember } from "./members.js";

export function canAccessCourse(
  member: CourseMember | undefined,
  course: "live" | "series"
) {
  if (!member || member.role === "admin") return true; // Undefined is the separately authenticated admin preview.
  // Existing installations retain their existing access until the migration is applied.
  return course === "live"
    ? member.access_live !== false
    : member.access_series !== false;
}
export async function requireLessonAccess(
  member: CourseMember | undefined,
  id: string
) {
  const item = (await library()).items.find(x => x.id === id && x.published);
  if (!item)
    throw new TRPCError({ code: "NOT_FOUND", message: "课程尚未开放" });
  if (!canAccessCourse(member, item.kind))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "您暂无此课程权限，请联系管理员或社群助理。",
    });
  return item;
}
