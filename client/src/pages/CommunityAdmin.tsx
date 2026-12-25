import { useEffect, useState } from "react";
import { Link } from "wouter";
import PageShell from "@/components/PageShell";
import { memberClient } from "@/components/courses/MemberLogin";
import { type CommunityContent, type CommunityRow, communityFields, contactEmailKey } from "@shared/communityContent";

const groups = [
  { title: "品牌与开场", indices: [0, 27, 28] },
  { title: "社群定位", indices: [29, 30, 31, 32] },
  { title: "投资理念", indices: [33, 34, 9, 10, 11, 12, 13, 14, 15, 16, 35] },
  { title: "农民模式与猎人模式", indices: [36, 37, 1, 2, 3, 4, 5, 6, 7, 8] },
  { title: "社群提供什么", indices: [38, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26] },
  { title: "加入说明与提示", indices: [39, 40, 41, 42, 43] },
];

export default function CommunityAdmin() {
  const [row, setRow] = useState<CommunityRow>();
  const [content, setContent] = useState<CommunityContent>({});
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    memberClient.communityContent.admin.query().then(result => {
      if (active) { setRow(result); setContent(result.draft); setState("ready"); }
    }).catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);
  function change(key: string, language: "zh" | "en", value: string, defaults: { zh: string; en: string }) {
    setContent(prev => ({ ...prev, [key]: { ...(prev[key] ?? defaults), [language]: value } }));
    setDirty(true); setMessage("");
  }
  async function run(action: "save" | "publish" | "restore") {
    if (!row || busy) return;
    if (action === "publish" && dirty) { setMessage("请先保存草稿，再发布。"); return; }
    if (action === "restore" && !window.confirm("恢复上一次发布版本？当前草稿也将被替换。")) return;
    setBusy(true); setMessage("");
    try {
      const result = action === "save"
        ? await memberClient.communityContent.saveDraft.mutate({ revision: row.revision, content })
        : action === "publish"
          ? await memberClient.communityContent.publish.mutate({ revision: row.revision })
          : await memberClient.communityContent.restore.mutate({ revision: row.revision });
      setRow(result); setContent(result.draft); setDirty(false);
      setMessage(action === "save" ? "草稿已保存，可以预览。" : action === "publish" ? "已发布，访客现在可以看到更新。" : "已恢复上一发布版本。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "操作失败，请稍后重试。"); }
    finally { setBusy(false); }
  }
  return <PageShell wide title="社群介绍管理" subtitle="分项编辑中英文，保存草稿并预览后发布。">
    <Link href="/about" className="text-sm underline underline-offset-4">← 返回社群介绍</Link>
    {state === "loading" && <p className="mt-8" role="status">正在加载内容…</p>}
    {state === "error" && <p className="mt-8 text-destructive" role="alert">无法加载管理页面，请确认管理员权限及数据库配置。</p>}
    {state === "ready" && row && <>
      <div className="sticky top-0 z-10 mt-6 flex flex-wrap items-center gap-3 rounded-lg border bg-background p-3">
        <button type="button" disabled={busy} onClick={() => void run("save")} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50">保存草稿</button>
        <Link href="/about/preview" target="_blank" className="rounded-md border px-4 py-2 text-sm">预览已保存草稿 ↗</Link>
        <button type="button" disabled={busy || dirty} onClick={() => void run("publish")} className="rounded-md border px-4 py-2 text-sm disabled:opacity-50">发布</button>
        <button type="button" disabled={busy || !row.previous} onClick={() => void run("restore")} className="rounded-md border px-4 py-2 text-sm disabled:opacity-50">恢复上一版本</button>
        {dirty && <span className="text-xs text-muted-foreground">有未保存的修改</span>}
      </div>
      {message && <p role="status" className="mt-4 text-sm">{message}</p>}
      <p className="mt-5 text-sm text-muted-foreground">预览展示上次保存的草稿。英文不修改时将保留原文。页面标题结构与布局保持一致。</p>
      <div className="mt-5 space-y-6">{groups.map(group => <section key={group.title}>
        <h2 className="mb-3 border-b pb-2 text-lg">{group.title}</h2>
        <div className="space-y-3">{group.indices.map(index => {
        const field = communityFields[index];
        const value = content[field.zh] ?? field;
        return <details key={field.zh} className="rounded-lg border bg-card">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">{String(index + 1).padStart(2, "0")} · {field.zh.length > 36 ? field.zh.slice(0, 36) + "…" : field.zh}</summary>
          <div className="grid gap-4 border-t p-4 sm:grid-cols-2">
            <label className="text-sm">中文<textarea rows={value.zh.length > 30 ? 4 : 2} maxLength={5000} value={value.zh} onChange={e => change(field.zh, "zh", e.target.value, field)} className="mt-2 w-full rounded-md border bg-background p-3" /></label>
            <label className="text-sm">English<textarea rows={value.en.length > 60 ? 4 : 2} maxLength={5000} value={value.en} onChange={e => change(field.zh, "en", e.target.value, field)} className="mt-2 w-full rounded-md border bg-background p-3" /></label>
          </div>
        </details>;
      })}</div></section>)}
      <label className="block rounded-lg border bg-card p-4 text-sm">联系邮箱
        <input type="email" required value={content[contactEmailKey]?.zh ?? "pnlnotes@gmail.com"} onChange={e => change(contactEmailKey, "zh", e.target.value, { zh: "pnlnotes@gmail.com", en: "" })} className="mt-2 block w-full rounded-md border bg-background p-3 sm:max-w-md" />
      </label></div>
    </>}
  </PageShell>;
}
