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
  onLogin,
}: {
  dashboard?: boolean;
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
  return (
    <form
      className="space-y-4"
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
      <h3 className={dashboard ? "text-2xl font-serif" : "text-sm"}>{dashboard ? "会员登录" : "会员邮箱登录"}</h3>
      <p className="text-xs text-muted-foreground leading-6">
        仅限已授权会员，使用邮箱验证码登录。
      </p>
      <label className="block text-sm" htmlFor="member-email">
        授权邮箱
      </label>
      <Input
        id="member-email"
        placeholder="请输入授权邮箱"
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
            6 位验证码
          </label>
          <Input
            id="member-code"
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
      <Button type="submit" className={dashboard ? "w-full h-11 bg-[#235343] hover:bg-[#193f34] text-white" : "w-full"} disabled={busy}>
        {busy ? "处理中…" : sent ? (dashboard ? "验证并进入实盘看板" : "验证并进入课程") : "获取验证码"}
      </Button>
      {sent && (
        <div className="flex justify-between text-xs">
          <button
            type="button"
            disabled={busy || wait > 0}
            onClick={() => void send()}
          >
            {wait ? `${wait} 秒后重发` : "重新发送"}
          </button>
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setCode("");
              setMessage("");
            }}
          >
            更换邮箱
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
