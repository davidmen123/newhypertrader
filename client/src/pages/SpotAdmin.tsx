import SpotJournalImage from "@/components/SpotJournalImage";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import PageShell from "@/components/PageShell";
import { memberClient } from "@/components/courses/MemberLogin";
import { type SpotEntryData, type SpotRecord, spotEntryData } from "@shared/spotJournal";

type Kind = SpotEntryData["kind"];
type Form = Record<string, string>;
const fields: Record<Kind, { key: string; label: string; type?: string; required?: boolean; options?: string[] }[]> = {
  holding: [
    { key: "symbol", label: "标的代码", required: true }, { key: "name", label: "标的名称" },
    { key: "market", label: "所属市场", required: true }, { key: "currency", label: "计价币种", required: true },
    { key: "average", label: "持仓均价", required: true }, { key: "allocation", label: "仓位（%）" },
    { key: "allocationBasis", label: "仓位统计口径" }, { key: "thesis", label: "当前持有逻辑", type: "textarea" },
    { key: "status", label: "持仓状态", options: ["持有中", "已清仓"] },
  ],
  operation: [
    { key: "symbol", label: "标的代码", required: true }, { key: "market", label: "所属市场", required: true },
    { key: "action", label: "操作类型", options: ["建仓", "加仓", "减仓", "清仓"] },
    { key: "occurredAt", label: "成交时间（当前设备时区）", type: "datetime-local", required: true },
    { key: "currency", label: "计价币种", required: true }, { key: "price", label: "成交价格", required: true },
    { key: "quantity", label: "成交数量（如 0.5 BTC 或 3成）" }, { key: "adjustment", label: "仓位比例（原调整比例或说明）" },
    { key: "reason", label: "操作理由", type: "textarea" }, { key: "reflection", label: "复盘说明", type: "textarea" },
  ],
  image: [
    { key: "title", label: "图片标题", required: true },
    { key: "notes", label: "图片说明", type: "textarea" },
  ],
  review: [
    { key: "month", label: "月份", type: "month", required: true },
    { key: "returnRate", label: "月收益率（%，可为负数）" },
    { key: "scope", label: "收益统计范围", required: true }, { key: "notes", label: "月度复盘", type: "textarea" },
  ],
};
const titles: Record<Kind, string> = { holding: "持仓", operation: "操作", review: "月度复盘", image: "图片" };
function initial(kind: Kind): Form {
  const result: Form = {};
  for (const field of fields[kind]) result[field.key] = field.options?.[0] ?? "";
  return result;
}
function localDate(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function summary(item: SpotRecord) {
  const d = item.data;
  return d.kind === "image" ? d.title : d.kind === "review" ? d.month + " · " + d.scope : d.symbol + " · " + d.market + (d.kind === "operation" ? " · " + d.action : "");
}
export default function SpotAdmin() {
  const [state, setState] = useState<"loading" | "admin" | "denied" | "error">("loading");
  const [items, setItems] = useState<SpotRecord[]>([]);
  const [kind, setKind] = useState<Kind>("holding");
  const [form, setForm] = useState<Form>(() => initial("holding"));
  const [id, setId] = useState<string>();
  const [published, setPublished] = useState(false);
  const [imageFile, setImageFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function load() { setItems(await memberClient.spotJournal.adminList.query()); }
  useEffect(() => {
    let active = true;
    memberClient.courses.members.status.query().then(async status => {
      if (!active) return;
      if (status.member?.role !== "admin") { setState("denied"); return; }
      await load();
      if (active) setState("admin");
    }).catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);
  function reset(next: Kind) { setKind(next); setForm(initial(next)); setId(undefined); setPublished(false); setImageFile(undefined); setMessage(""); }
  function edit(item: SpotRecord) {
    const next: Form = {};
    for (const [key, value] of Object.entries(item.data)) if (key !== "kind") next[key] = String(value);
    if (item.data.kind === "holding") next.status = item.data.status === "open" ? "持有中" : "已清仓";
    if (item.data.kind === "operation") next.occurredAt = localDate(item.data.occurredAt);
    setImageFile(undefined); setKind(item.kind); setForm(next); setId(item.id); setPublished(item.published); setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMessage("");
    let values: Record<string, unknown> = { ...form, kind };
    if (kind === "holding") values.status = form.status === "已清仓" ? "closed" : "open";
    if (kind === "operation") {
      const d = new Date(form.occurredAt);
      if (Number.isNaN(d.getTime())) { setMessage("请填写有效的成交时间"); return; }
      values = { ...values, occurredAt: d.toISOString() };
    }
    if (kind === "image" && !form.imageKey && !imageFile) { setMessage("请选择一张图片"); return; }
    if (kind === "operation" && !form.imageKey) delete values.imageKey;
    if ((kind === "image" || kind === "operation") && imageFile) values.imageKey = "spot-journal/00000000-0000-4000-8000-000000000000.png";
    const parsed = spotEntryData.safeParse(values);
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "请检查输入"); return; }
    setBusy(true);
    try {
      let data = parsed.data;
      if ((data.kind === "image" || data.kind === "operation") && imageFile) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(imageFile.type) || imageFile.size > 2 * 1024 * 1024) throw new Error("请选择不超过 2 MB 的 JPEG、PNG 或 WebP 图片");
        const raw = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("读取图片失败"));
          reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
          reader.readAsDataURL(imageFile);
        });
        const uploaded = await memberClient.spotJournal.uploadImage.mutate({ base64: raw });
        data = { ...data, imageKey: uploaded.key };
        setForm(previous => ({ ...previous, imageKey: uploaded.key }));
        setImageFile(undefined);
      }
      await memberClient.spotJournal.save.mutate({ id, published, data });
      await load(); reset(kind); setMessage("保存成功");
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败，请重试"); }
    finally { setBusy(false); }
  }
  async function remove(item: SpotRecord) {
    if (!window.confirm("确定删除这条记录吗？删除后无法恢复。")) return;
    setBusy(true); setMessage("");
    try { await memberClient.spotJournal.remove.mutate({ id: item.id }); await load(); if (id === item.id) reset(kind); setMessage("已删除"); }
    catch (error) { setMessage(error instanceof Error ? error.message : "删除失败"); }
    finally { setBusy(false); }
  }
  return <PageShell wide title="现货投资管理" subtitle="手动维护持仓、操作记录和月度复盘。">
    <Link href="/spot-investments" className="text-sm underline underline-offset-4">← 返回现货投资实录</Link>
    {state === "loading" && <p className="mt-6">正在验证管理员身份…</p>}
    {state === "denied" && <p role="alert" className="mt-6">需要管理员权限。</p>}
    {state === "error" && <p role="alert" className="mt-6">无法加载管理数据，请检查数据库配置后刷新重试。</p>}
    {state === "admin" && <>
      <div className="mt-8 flex flex-wrap gap-2">{(Object.keys(titles) as Kind[]).filter(k => k !== "image" || items.some(item => item.kind === "image")).map(k => <button key={k} type="button" onClick={() => reset(k)} className={`rounded-md border px-4 py-2 text-sm ${kind === k ? "bg-primary text-primary-foreground" : ""}`}>{titles[k]}</button>)}</div>
      <form onSubmit={save} className="mt-5 rounded-lg border bg-card p-5 sm:p-6">
        <h2 className="mb-5 text-xl">{id ? "编辑" : "新增"}{titles[kind]}</h2>
        <div className="grid gap-4 sm:grid-cols-2">{fields[kind].map(f => <label key={f.key} className={`block text-sm ${f.type === "textarea" ? "sm:col-span-2" : ""}`}>
          <span className="mb-1.5 block">{f.label}{f.required && " *"}</span>
          {f.options ? <select className="w-full rounded-md border bg-background px-3 py-2" value={form[f.key] ?? ""} onChange={e => setForm({ ...form, [f.key]: e.target.value })}>{f.options.map(v => <option key={v}>{v}</option>)}</select> : f.type === "textarea" ? <textarea className="w-full rounded-md border bg-background px-3 py-2" rows={3} value={form[f.key] ?? ""} onChange={e => setForm({ ...form, [f.key]: e.target.value })} /> : <input required={f.required} type={f.type ?? "text"} className="w-full rounded-md border bg-background px-3 py-2" value={form[f.key] ?? ""} onChange={e => setForm({ ...form, [f.key]: e.target.value })} />}
        </label>)}</div>
        {(kind === "image" || kind === "operation") && <label className="mt-5 block text-sm">上传图片（选填，JPEG、PNG 或 WebP，最大 2 MB）
          <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full" onChange={e => setImageFile(e.target.files?.[0])} />
          {form.imageKey && !imageFile && <span className="mt-2 block text-muted-foreground">已上传图片，选择新文件可替换。</span>}
        </label>}
        {kind === "operation" && form.imageKey && !imageFile && <div className="mt-3">
          {id && <div className="max-w-sm"><SpotJournalImage id={id} title="操作配图" /></div>}
          <button type="button" className="mt-2 text-sm underline" onClick={() => setForm(previous => ({ ...previous, imageKey: "" }))}>移除配图</button>
        </div>}
        <label className="mt-5 flex items-center gap-2 text-sm"><input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} />发布给会员（不勾选为草稿）</label>
        {message && <p role="status" className="mt-4 text-sm">{message}</p>}
        <div className="mt-5 flex gap-3"><button disabled={busy} className="rounded-md bg-primary px-5 py-2 text-primary-foreground disabled:opacity-50">保存</button>{id && <button type="button" onClick={() => reset(kind)} className="rounded-md border px-5 py-2">取消编辑</button>}</div>
      </form>
      <section className="mt-9"><h2 className="mb-4 text-xl">已保存的{titles[kind]}记录</h2>
        {items.filter(x => x.kind === kind).length === 0 && <p className="text-sm text-muted-foreground">暂无记录。</p>}
        <div className="divide-y rounded-lg border">{items.filter(x => x.kind === kind).map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"><span>{summary(item)} <span className="text-muted-foreground">· {item.published ? "已发布" : "草稿"}</span></span><div className="flex gap-4"><button type="button" onClick={() => edit(item)} className="underline">编辑</button><button type="button" disabled={busy} onClick={() => void remove(item)} className="text-destructive underline">删除</button></div></div>)}</div>
      </section>
    </>}
  </PageShell>;
}
