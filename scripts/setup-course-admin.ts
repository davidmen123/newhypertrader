/** Run once after applying the member migration. No emails or passwords are sent. */
import "dotenv/config";
import { supabaseRequest, restPath } from "../server/courses/supabase";
import {
  findMember,
  normalizeEmail,
  type CourseMember,
} from "../server/courses/members";
const email = normalizeEmail(process.env.COURSE_ADMIN_EMAIL ?? "");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  throw Error("请设置 COURSE_ADMIN_EMAIL");
const existing = await findMember("email", email);
if (existing) {
  if (existing.role !== "admin")
    throw Error(
      "该邮箱已有学员身份，请在数据库中审查后设置管理员，脚本不会自动提权"
    );
  console.log("课程管理员已存在，未修改授权。");
} else {
  const result = await supabaseRequest<{
    users: { id: string; email: string }[];
  }>("/auth/v1/admin/users?page=1&per_page=1000", { admin: true });
  let user = result.users.find(u => normalizeEmail(u.email ?? "") === email);
  if (!user)
    user = await supabaseRequest<{ id: string; email: string }>(
      "/auth/v1/admin/users",
      { admin: true, method: "POST", body: { email, email_confirm: true } }
    );
  await supabaseRequest<CourseMember[]>(restPath("course_members"), {
    admin: true,
    method: "POST",
    body: { email, auth_user_id: user.id, role: "admin" },
  });
  console.log("已创建指定邮箱的课程管理员；尚未发送验证码。");
}
