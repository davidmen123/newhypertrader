import AccountMenu from "@/components/AccountMenu";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import PageShell from "@/components/PageShell";
import CourseManager from "@/components/courses/CourseManager";
import MemberAdmin from "@/components/courses/MemberAdmin";
import { memberClient } from "@/components/courses/MemberLogin";

export default function CourseAdmin() {
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "admin" | "denied" | "error">(
    "loading"
  );
  useEffect(() => {
    let active = true;
    memberClient.courses.members.status
      .query()
      .then(result => {
        if (!active) return;
        setEmail(result.member?.maskedEmail ?? null);
        setState(result.member?.role === "admin" ? "admin" : "denied");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <PageShell
      wide
      accountMenu={<AccountMenu maskedEmail={email} />}
      title="课程管理后台"
      subtitle="管理视频课程、会员授权与观看记录。"
    >
      <Link
        href="/courses"
        className="inline-block mb-6 text-sm underline underline-offset-4"
      >
        ← 返回课程中心
      </Link>
      {state === "loading" && <p role="status">正在验证管理员身份…</p>}
      {state === "denied" && (
        <p role="alert">请先使用管理员邮箱在课程中心登录。</p>
      )}
      {state === "error" && (
        <p role="alert">暂时无法验证管理员身份，请刷新页面重试。</p>
      )}
      {state === "admin" && (
        <>
          <Link href="/spot-investments/admin" className="mb-6 inline-flex min-h-11 items-center rounded-md border px-4 text-sm hover:bg-muted">现货投资管理 →</Link>
          <CourseManager />
          <MemberAdmin />
        </>
      )}
    </PageShell>
  );
}
