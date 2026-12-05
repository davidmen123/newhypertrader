import { useCallback, useEffect, useState } from "react";
import { memberClient } from "./MemberLogin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
function oneYearLater(date: string) {
  if (!date) return "";
  const [year, month, day] = date.split("-").map(Number);
  const lastDay = new Date(year + 1, month, 0).getDate();
  return `${year + 1}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}T00:00`;
}
function localDateTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
type Rows = Awaited<ReturnType<typeof memberClient.courses.members.list.query>>;
export default function MemberAdmin() {
  const [rows, setRows] = useState<Rows>([]),
    [emails, setEmails] = useState(""),
    [expires, setExpires] = useState(""),
    [joined, setJoined] = useState(""),
    [editingId, setEditingId] = useState(""),
    [editJoined, setEditJoined] = useState(""),
    [editExpires, setEditExpires] = useState(""),
    [accessLive, setAccessLive] = useState(true),
    [accessSeries, setAccessSeries] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const load = useCallback(async () => {
    try {
      setRows(await memberClient.courses.members.list.query());
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "加载失败");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <details className="glass-card p-5 mb-6">
      <summary className="cursor-pointer text-sm">会员授权管理</summary>
      <form
        className="mt-5 space-y-4"
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          try {
            const list = Array.from(
              new Set(emails.split(/[\s,;，；]+/).filter(Boolean))
            );
            if (list.length > 100)
              throw Error("每次最多导入 100 个邮箱，请分批提交");
            const result: { email: string; ok: boolean; message?: string }[] =
              [];
            // Small sequential requests stay within Vercel's execution limit.
            for (let index = 0; index < list.length; index += 5) {
              result.push(
                ...(await memberClient.courses.members.grant.mutate({
                  emails: list.slice(index, index + 5),
                  accessLive, accessSeries,
                  joinedOn: joined || null,
                  expiresAt: expires ? new Date(expires).toISOString() : null,
                }))
              );
            }
            const failed = result.filter(r => !r.ok);
            setMessage(
              `成功授权 ${result.length - failed.length} 个邮箱${failed.length ? "；失败：" + failed.map(r => r.email).join("、") : ""}`
            );
            if (!failed.length) setEmails("");
            await load();
          } catch (e) {
            setMessage(e instanceof Error ? e.message : "授权失败");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="block text-sm" htmlFor="grant-emails">
          新增 / 续期邮箱（批量导入每行一个，最多 100 个）
        </label>
        <textarea
          id="grant-emails"
          required
          className="w-full min-h-24 rounded-md border bg-background p-3 text-sm"
          value={emails}
          onChange={e => setEmails(e.target.value)}
        />
        <label className="block text-sm" htmlFor="grant-joined">加入日期（同批邮箱共用）</label>
        <Input id="grant-joined" type="date" value={joined} onChange={e => { setJoined(e.target.value); setExpires(oneYearLater(e.target.value)); }} />
        <p className="text-xs text-muted-foreground">选择加入日期后自动填入一年后的同日零点，可手动修改到期时间；2 月 29 日按次年 2 月 28 日计算。</p>
        <label className="block text-sm" htmlFor="grant-expiry">
          有效期至（留空为长期有效，按当前设备时区）
        </label>
        <Input
          id="grant-expiry"
          type="datetime-local"
          value={expires}
          onChange={e => setExpires(e.target.value)}
        />
        <fieldset className="space-y-2 text-sm"><legend className="mb-2">课程权益</legend>
          <label className="flex items-center gap-2"><input type="checkbox" checked={accessLive} onChange={e => setAccessLive(e.target.checked)} /> 内部私享会</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={accessSeries} onChange={e => setAccessSeries(e.target.checked)} /> 交易决策课</label>
        </fieldset>
        <Button disabled={busy} type="submit">
          {busy ? "保存中…" : "保存授权"}
        </Button>
        <p className="text-xs text-muted-foreground">
          为已有学员保存授权会同时更新所选课程权益及有效期，或恢复已撤销的授权。
        </p>
      </form>
      {message && (
        <p role="status" className="my-4 text-sm">
          {message}
        </p>
      )}
      <div className="overflow-x-auto mt-5">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              <th className="p-2">邮箱 / 会员编号</th>
              <th className="p-2">状态 / 有效期</th>
              <th className="p-2">课程权益</th>
              <th className="p-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} className="border-t">
                <td className="p-2">
                  {r.email}
                  <span className="block text-muted-foreground mt-1">
                    {r.member_number}
                  </span>
                </td>
                <td className="p-2">
                  {r.role === "admin"
                    ? "管理员"
                    : r.revoked_at
                      ? "已撤销"
                      : r.expires_at && Date.parse(r.expires_at) <= Date.now()
                        ? "已到期"
                        : "有效"}
                  <span className="block mt-1">加入：{r.joined_on || "未填写"}</span>
                  <span className="block mt-1">
                    {r.expires_at
                      ? new Date(r.expires_at).toLocaleString()
                      : "长期有效"}
                  </span>
                </td>
                <td className="p-2">{r.role === "admin" ? "全部课程" : <div className="space-y-2">{([ ["live", "内部私享会", r.access_live !== false], ["series", "交易决策课", r.access_series !== false] ] as const).map(([kind, label, checked]) => <label key={kind} className="flex gap-2 items-center"><input type="checkbox" checked={checked} disabled={busy} onChange={async e => {
                  setBusy(true);
                  try { await memberClient.courses.members.setAccess.mutate({ id: r.id, accessLive: kind === "live" ? e.target.checked : r.access_live !== false, accessSeries: kind === "series" ? e.target.checked : r.access_series !== false }); setMessage("课程权益已更新。"); await load(); }
                  catch (error) { setMessage(error instanceof Error ? error.message : "权益更新失败"); }
                  finally { setBusy(false); }
                }} />{label}</label>)}</div>}</td>
                <td className="p-2">
                  {r.role !== "admin" && <div className="mb-2">{editingId === r.id ? <div className="space-y-2">
                    <label className="block">加入日期<Input type="date" value={editJoined} onChange={e => setEditJoined(e.target.value)} /></label>
                    <label className="block">有效期至<Input type="datetime-local" value={editExpires} onChange={e => setEditExpires(e.target.value)} /></label>
                    <button type="button" className="underline mr-3" onClick={() => setEditExpires(oneYearLater(editJoined))}>按加入日期计算一年</button>
                    <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await memberClient.courses.members.setDates.mutate({ id: r.id, joinedOn: editJoined || null, expiresAt: editExpires ? new Date(editExpires).toISOString() : null }); setEditingId(""); setMessage("会员日期已更新。"); await load(); } catch (e) { setMessage(e instanceof Error ? e.message : "更新失败"); } finally { setBusy(false); } }}>保存日期</Button>
                    <button type="button" className="ml-2 underline" onClick={() => setEditingId("")}>取消</button>
                  </div> : <button type="button" className="underline" onClick={() => { setEditingId(r.id); setEditJoined(r.joined_on || ""); setEditExpires(localDateTime(r.expires_at)); }}>修改日期</button>}</div>}
                  {r.role !== "admin" && !r.revoked_at && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await memberClient.courses.members.revoke.mutate({
                            id: r.id,
                          });
                          setMessage(
                            "已撤销授权，该学员无法再获取新的课程播放签名。"
                          );
                          await load();
                        } catch (e) {
                          setMessage(
                            e instanceof Error ? e.message : "撤销失败"
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      撤销授权
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
