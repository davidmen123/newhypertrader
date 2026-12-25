import { useEffect, useState } from "react";
import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "../../../../server/routers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
export const memberClient = createTRPCProxyClient<AppRouter>({
  links: [httpBatchLink({ url: "/api/trpc", transformer: superjson })],
});
export type MemberIdentity = NonNullable<
  Awaited<
    ReturnType<typeof memberClient.courses.members.status.query>
  >["member"]
>;
export default function MemberLogin({
  dashboard = false,
  english = false,
  onLogin,
}: {
  dashboard?: boolean;
  english?: boolean;
  // eslint-disable-next-line no-unused-vars -- Callback type.
  onLogin: (member: MemberIdentity) => Promise<void>;
}) {
  const [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(v => v - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  async function send() {
    setBusy(true);
    setError("");
    try {
      const r = await memberClient.courses.members.sendCode.mutate({ email });
      setSent(true);
      setMessage(r.message);
      setWait(60);
    } catch (e) {
      setError(e instanceof Error ? e.message : "发送失败");
    } finally {
      setBusy(false);
    }
  }
  const fieldStyle = dashboard
    ? "rounded-none border-0 border-b border-current/20 bg-transparent dark:bg-transparent px-0 h-12 shadow-none placeholder:text-current/55"
    : undefined;
  return (
    <form
      className={dashboard ? "space-y-3" : "space-y-4"}
      onSubmit={async e => {
        e.preventDefault();
        if (!sent) {
          await send();
          return;
        }
        setBusy(true);
        setError("");
        try {
          const m = await memberClient.courses.members.verifyCode.mutate({
            email,
            code,
          });
          await onLogin(m);
        } catch (e) {
          setError(e instanceof Error ? e.message : "验证失败");
        } finally {
          setBusy(false);
        }
      }}
    >
      {dashboard ? (
        <h3 className="mb-8 text-2xl tracking-wider" style={{fontFamily:"var(--club-serif)"}}>
          {english ? "Member sign in" : "会员登录"}
        </h3>
      ) : (
        <>
          <h3 className="text-sm">会员邮箱登录</h3>
          <p className="text-xs text-muted-foreground leading-6">
            仅限已授权会员，使用邮箱验证码登录。
          </p>
        </>
      )}
      <label className={dashboard ? "block text-[13px] mb-0" : "block text-sm"} htmlFor="member-email">
        {english ? "Member email" : "授权邮箱"}
      </label>
      <Input
        id="member-email"
        className={fieldStyle}
        placeholder={english ? "Email address" : dashboard ? "请输入您的邮箱地址" : "请输入授权邮箱"}
        type="email"
        autoComplete="email"
        required
        value={email}
        disabled={busy || sent}
        onChange={e => setEmail(e.target.value)}
      />
      {sent && (
        <>
          <label className="block text-sm" htmlFor="member-code">
            {english ? "6-digit code" : "6 位验证码"}
          </label>
          <Input
            id="member-code"
            className={fieldStyle}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, ""))}
          />
        </>
      )}
      <Button type="submit" className={dashboard ? "w-full mt-6 h-12 rounded-sm justify-between px-5 tracking-wider bg-[#204d3e] hover:bg-[#193f34] text-[#f7f5ee] dark:bg-[#d6e5da] dark:text-[#12231e] dark:hover:bg-[#c5d8cb]" : "w-full"} disabled={busy}>
        {english
          ? busy ? "Processing…" : sent ? "Verify and enter" : "Get code"
          : busy ? "处理中…" : sent ? (dashboard ? "验证并进入实盘看板" : "验证并进入课程") : "获取验证码"}
        {dashboard && <span aria-hidden="true" className="text-xl">⟶</span>}
      </Button>
      {dashboard && !sent && (
        <p className="text-xs opacity-75">{english ? "For authorized members only. Please contact the administrator for access." : "仅限已授权会员访问，请联系管理员获取登录权限"}</p>
      )}
      {sent && (
        <div className="flex justify-between text-xs">
          <button
            type="button"
            disabled={busy || wait > 0}
            onClick={() => void send()}
          >
            {english ? (wait ? `Resend in ${wait}s` : "Resend") : wait ? `${wait} 秒后重发` : "重新发送"}
          </button>
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setCode("");
              setMessage("");
            }}
          >
            {english ? "Change email" : "更换邮箱"}
          </button>
        </div>
      )}
      {message && (
        <p role="status" className="text-xs text-muted-foreground leading-6">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
    </form>
  );
}
