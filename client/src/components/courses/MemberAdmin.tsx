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
    [entries, setEntries] = useState([{ email: "", wechat: "", joined: "", expires: "", kind: "regular" as "regular" | "gift", note: "" }]),
    [editWechat, setEditWechat] = useState(""),
    [editKind, setEditKind] = useState<"regular" | "gift">("regular"),
    [editNote, setEditNote] = useState(""),
    [kindFilter, setKindFilter] = useState<"all" | "regular" | "gift">("all"),
    [editingId, setEditingId] = useState(""),
    [editJoined, setEditJoined] = useState(""),
    [editExpires, setEditExpires] = useState(""),
    [accessLive, setAccessLive] = useState(true),
    [accessSeries, setAccessSeries] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [statusFilter, setStatusFilter] = useState<"active" | "revoked" | "expired">("active"),
    [ranking, setRanking] = useState<Awaited<ReturnType<typeof memberClient.courses.members.watchRanking.query>>>([]),
    [rankingError, setRankingError] = useState(""),
    [replays, setReplays] = useState<Awaited<ReturnType<typeof memberClient.courses.members.replayDates.query>>>([]),
    [replayError, setReplayError] = useState("");
  const load = useCallback(async () => {
    try {
      setRows(await memberClient.courses.members.list.query());
      try { setReplays(await memberClient.courses.members.replayDates.query()); setReplayError(""); } catch { setReplayError("课程日期加载失败，请检查数据库配置。"); }
      try { setRanking(await memberClient.courses.members.watchRanking.query()); setRankingError(""); } catch { setRankingError("观看统计暂不可用，请检查数据库配置。"); }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "加载失败");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const statusOf = (r: Rows[number]) => r.revoked_at ? "revoked" : r.expires_at && Date.parse(r.expires_at) <= Date.now() ? "expired" : "active";
  const visibleRows = rows.filter(r => statusOf(r) === statusFilter && (kindFilter === "all" || (r.member_kind || "regular") === kindFilter));
  return (
    <details open className="glass-card p-5 mb-6">
      <summary className="cursor-pointer text-sm">会员授权管理</summary>
      <details className="mt-5 border rounded-lg p-4"><summary className="text-sm">会员观看排行</summary>
        <p className="text-xs text-muted-foreground mt-3">按观看过的视频数量排序；数量相同时按累计观看时间排序。仅统计功能上线后的播放，时长为估算值。</p>
        {rankingError && <p role="alert" className="text-sm mt-2">{rankingError}</p>}
        {!rankingError && ranking.length === 0 && <p className="text-sm mt-3">暂无观看记录</p>}
        <ol className="mt-3">{ranking.map((r, i) => <li key={r.id} className="border-t py-3 text-sm flex flex-wrap gap-x-5 gap-y-1"><span>{i + 1}</span><span className="flex-1">{r.wechatName || "未填写微信名"} · {r.email}</span><span>{r.videos} 个视频</span><span>{Math.floor(r.seconds / 3600)} 小时 {Math.floor(r.seconds % 3600 / 60)} 分钟</span></li>)}</ol>
      </details>
      <details className="mt-5 border rounded-lg p-4"><summary className="text-sm">直播日期管理</summary>
        <p className="text-xs text-muted-foreground mt-3">仅管理员可见；填写后用于时间排序，日期未知的课程排在已填写日期的课程之后。保存后刷新课程中心查看新排序。</p>
        {replayError && <p role="alert" className="text-sm mt-2">{replayError}</p>}
        <div className="mt-3">{replays.map(item => <div key={item.id} className="flex flex-wrap gap-3 items-center border-t py-3"><span className="text-sm flex-1 min-w-40">{item.title}</span><Input aria-label={`${item.title}直播日期`} className="w-auto" type="date" value={item.date || ""} onChange={e => setReplays(rows => rows.map(row => row.id === item.id ? { ...row, date: e.target.value || null } : row))} /><Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await memberClient.courses.members.setReplayDate.mutate({ lessonId: item.id, date: item.date }); setMessage("直播日期已保存，刷新页面后更新排序。"); } catch (e) { setMessage(e instanceof Error ? e.message : "保存失败"); } finally { setBusy(false); } }}>保存</Button></div>)}</div>
      </details>
      <form
        className="mt-5 space-y-4"
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          try {
            if (entries.length > 100) throw Error("每次最多导入 100 位会员");
            const result: { email: string; ok: boolean; message?: string }[] = [];
            for (const entry of entries) {
              result.push(...await memberClient.courses.members.grant.mutate({
                emails: [entry.email.trim()], wechatName: entry.wechat.trim() || null, memberKind: entry.kind, adminNote: entry.note.trim() || null,
                joinedOn: entry.joined || null, expiresAt: entry.expires ? new Date(entry.expires).toISOString() : null,
                accessLive, accessSeries,
              }));
            }
            const failed = result.filter(r => !r.ok);
            setMessage(`成功授权 ${result.length - failed.length} 个邮箱${failed.length ? "；失败：" + failed.map(r => r.email).join("、") : ""}`);
            if (!failed.length) setEntries([{ email: "", wechat: "", joined: "", expires: "", kind: "regular" as "regular" | "gift", note: "" }]);
            await load();
          } catch (e) {
            setMessage(e instanceof Error ? e.message : "授权失败");
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-sm">新增 / 续期会员</p>
        {entries.map((entry, index) => <div key={index} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 border rounded-lg p-3">
          <label className="text-sm">邮箱<Input type="email" required value={entry.email} onChange={e => setEntries(a => a.map((x, i) => i === index ? { ...x, email: e.target.value } : x))} /></label>
          <label className="text-sm">微信名<Input maxLength={100} value={entry.wechat} onChange={e => setEntries(a => a.map((x, i) => i === index ? { ...x, wechat: e.target.value } : x))} /></label>
          <label className="text-sm">加入日期<Input type="date" value={entry.joined} onChange={e => { const date = e.target.value; setEntries(a => a.map((x, i) => i === index ? { ...x, joined: date, expires: oneYearLater(date) } : x)); }} /></label>
          <label className="text-sm">有效期至<Input type="datetime-local" value={entry.expires} onChange={e => setEntries(a => a.map((x, i) => i === index ? { ...x, expires: e.target.value } : x))} /></label>
          <label className="text-sm">会员类型<select className="w-full h-10 rounded-md border bg-background px-3" value={entry.kind} onChange={e => setEntries(a => a.map((x, i) => i === index ? { ...x, kind: e.target.value as "regular" | "gift" } : x))}><option value="regular">普通会员</option><option value="gift">友情赠送</option></select></label>
          <label className="text-sm">备注（可选）<Input maxLength={500} value={entry.note} onChange={e => setEntries(a => a.map((x, i) => i === index ? { ...x, note: e.target.value } : x))} /></label>
          {entries.length > 1 && <button type="button" className="text-sm underline text-left" onClick={() => setEntries(a => a.filter((_, i) => i !== index))}>删除此行</button>}
        </div>)}
        <button type="button" className="text-sm underline" onClick={() => setEntries(a => [...a, { email: "", wechat: "", joined: "", expires: "", kind: "regular" as "regular" | "gift", note: "" }])}>＋ 添加会员</button>
        <p className="text-xs text-muted-foreground">填写加入日期自动计算一年后的同日零点，可手动修改；有效期留空为长期有效，按设备时区。课程权益对本次所有会员相同。</p>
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
      <div className="flex flex-wrap gap-2 mt-5" aria-label="会员状态筛选">
        {([ ["active", "在期"], ["revoked", "已撤销"], ["expired", "已过期"] ] as const).map(([status, label]) => <button key={status} type="button" aria-pressed={statusFilter === status} onClick={() => setStatusFilter(status)} className={`rounded-md border px-3 py-2 text-sm ${statusFilter === status ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`}>{label}（{rows.filter(r => statusOf(r) === status).length}）</button>)}
      </div>
      <div className="flex flex-wrap gap-2 mt-3" aria-label="会员类型筛选">{([ ["all", "全部类型"], ["regular", "普通会员"], ["gift", "友情赠送"] ] as const).map(([kind, label]) => <button key={kind} type="button" aria-pressed={kindFilter === kind} onClick={() => setKindFilter(kind)} className={`rounded-md border px-3 py-2 text-sm ${kindFilter === kind ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`}>{label}</button>)}</div>
      {visibleRows.length === 0 && <p className="mt-4 text-sm text-muted-foreground">此分类暂无会员。</p>}
      <div className="overflow-x-auto mt-5">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              <th className="p-2">序号</th>
              <th className="p-2">邮箱 / 微信名</th>
              <th className="p-2">会员类型 / 备注</th>
              <th className="p-2">状态 / 有效期</th>
              <th className="p-2">课程权益</th>
              <th className="p-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((r, index) => (
              <tr key={r.id} className="border-t">
                <td className="p-2">{index + 1}</td>
                <td className="p-2">
                  {r.email}
                  <span className="block mt-1">微信名：{r.wechat_name || "未填写"}</span>
                </td>
                <td className="p-2">{r.role === "admin" ? "管理员" : r.member_kind === "gift" ? "友情赠送" : "普通会员"}<span className="block mt-1 text-muted-foreground">{r.admin_note || ""}</span></td>
                <td className="p-2">
                  {r.role === "admin"
                    ? "管理员"
                    : r.revoked_at
                      ? "已撤销"
                      : r.expires_at && Date.parse(r.expires_at) <= Date.now()
                        ? "已到期"
                        : r.expires_at && Date.parse(r.expires_at) - Date.now() <= 30 * 86400000 ? "30天内到期" : "有效"}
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
                    <label className="block">会员类型<select className="w-full rounded-md border bg-background p-2" value={editKind} onChange={e => setEditKind(e.target.value as "regular" | "gift")}><option value="regular">普通会员</option><option value="gift">友情赠送</option></select></label>
                    <label className="block">备注<Input maxLength={500} value={editNote} onChange={e => setEditNote(e.target.value)} /></label>
                    <label className="block">微信名<Input maxLength={100} value={editWechat} onChange={e => setEditWechat(e.target.value)} /></label>
                    <label className="block">加入日期<Input type="date" value={editJoined} onChange={e => setEditJoined(e.target.value)} /></label>
                    <label className="block">有效期至<Input type="datetime-local" value={editExpires} onChange={e => setEditExpires(e.target.value)} /></label>
                    <button type="button" className="underline mr-3" onClick={() => setEditExpires(oneYearLater(editJoined))}>按加入日期计算一年</button>
                    <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await memberClient.courses.members.setDates.mutate({ id: r.id, joinedOn: editJoined || null, wechatName: editWechat.trim() || null, memberKind: editKind, adminNote: editNote.trim() || null, expiresAt: editExpires ? new Date(editExpires).toISOString() : null }); setEditingId(""); setMessage("会员日期已更新。"); await load(); } catch (e) { setMessage(e instanceof Error ? e.message : "更新失败"); } finally { setBusy(false); } }}>保存资料</Button>
                    <button type="button" className="ml-2 underline" onClick={() => setEditingId("")}>取消</button>
                  </div> : <button type="button" className="underline" onClick={() => { setEditingId(r.id); setEditKind(r.member_kind || "regular"); setEditNote(r.admin_note || ""); setEditWechat(r.wechat_name || ""); setEditJoined(r.joined_on || ""); setEditExpires(localDateTime(r.expires_at)); }}>修改资料</button>}</div>}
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
