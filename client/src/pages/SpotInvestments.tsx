import Changelog from "@/components/Changelog";
import { ChevronDown } from "lucide-react";
import SpotJournalImage from "@/components/SpotJournalImage";
import { useEffect, useState } from "react";
import { memberClient } from "@/components/courses/MemberLogin";
import type { SpotRecord } from "@shared/spotJournal";
import { Link } from "wouter";
import AccountMenu from "@/components/AccountMenu";
import BrandLogo from "@/components/BrandLogo";
import TradingRecordsMenu from "@/components/TradingRecordsMenu";
import { useLang } from "@/contexts/LangContext";

export default function SpotInvestments() {
  const { lang } = useLang();
  const zh = lang === "zh";
  const [records, setRecords] = useState<SpotRecord[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    memberClient.spotJournal.list.query().then(result => {
      if (active) { setRecords(result); setState("ready"); }
    }).catch(() => { if (active) setState("error"); });
    memberClient.courses.members.status.query().then(result => {
      if (active) setAdmin(result.member?.role === "admin");
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const images = records.filter(item => item.data.kind === "image");
  const holdings = records.filter(item => item.data.kind === "holding" && item.data.status === "open");
  const closed = records.filter(item => item.data.kind === "holding" && item.data.status === "closed");
  const operations = records.filter(item => item.data.kind === "operation").sort((a, b) =>
    a.data.kind === "operation" && b.data.kind === "operation" ? b.data.occurredAt.localeCompare(a.data.occurredAt) : 0);
  const reviews = records.filter(item => item.data.kind === "review").sort((a, b) =>
    a.data.kind === "review" && b.data.kind === "review" ? b.data.month.localeCompare(a.data.month) : 0);
  const sections = [
    [zh ? "最近操作" : "Recent activity", zh ? "暂无操作记录。" : "No activity yet."],
    [zh ? "已清仓记录" : "Closed positions", zh ? "暂无已清仓记录。" : "No closed positions yet."],
    [zh ? "月度收益与复盘" : "Monthly returns and review", zh ? "暂无月度收益记录。" : "No monthly returns recorded yet."],
  ];
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-12">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b py-6">
          <Link href="/" aria-label={zh ? "返回首页" : "Back to home"}><BrandLogo /></Link>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:gap-x-6">
            <nav aria-label={zh ? "主导航" : "Main navigation"} className="flex flex-wrap items-center gap-3 text-sm sm:gap-6">
              <TradingRecordsMenu current="spot" />
              <Link href="/courses" className="py-2 text-muted-foreground hover:text-foreground">{zh ? "课程中心" : "Courses"}</Link>
              <Link href="/about" className="py-2 text-muted-foreground hover:text-foreground">{zh ? "关于社群" : "Community"}</Link>
            </nav>
            <AccountMenu />
          </div>
        </header>
        <div className="border-b border-primary/50 pb-6 pt-10 sm:pt-12">
          <span className="text-[11px] tracking-[0.16em] text-[#8a652d] dark:text-[#daba80]">SPOT INVESTMENT</span>
          <h1 className="mt-2 text-3xl tracking-wide sm:text-4xl" style={{ fontFamily: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", serif' }}>{zh ? "现货投资实录" : "Spot investment journal"}</h1>
        </div>
        {admin && <div className="mt-5 flex justify-end"><Link href="/spot-investments/admin" className="rounded-md border px-4 py-2 text-sm hover:bg-muted">现货投资管理 →</Link></div>}
        {state === "loading" && <p role="status" className="py-10 text-sm text-muted-foreground">{zh ? "正在加载投资记录…" : "Loading investment records…"}</p>}
        {state === "error" && <p role="alert" className="py-10 text-sm text-destructive">{zh ? "投资记录暂时无法加载，请稍后刷新重试。" : "Unable to load records. Please refresh and try again."}</p>}
        {state === "ready" && <>
        <section className="mt-9" aria-labelledby="spot-holdings">
          <h2 id="spot-holdings" className="font-serif text-2xl">{zh ? "当前持仓" : "Current holdings"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{zh ? "记录现货持仓及投资思考" : "Positions and investment notes"}</p>
          <div className="mt-5 overflow-hidden rounded-lg border bg-card">
            <div className="hidden grid-cols-[1.4fr_1fr_.8fr_1.3fr] gap-4 border-b bg-muted/50 px-6 py-3 text-xs text-muted-foreground sm:grid">
              <span>{zh ? "标的／市场" : "Asset / market"}</span><span>{zh ? "持仓均价" : "Average cost"}</span><span>{zh ? "仓位" : "Position"}</span><span>{zh ? "最近操作" : "Latest activity"}</span>
            </div>
            {holdings.length === 0 && <p className="px-5 py-12 text-center text-sm text-muted-foreground">{zh ? "暂无持仓记录，后续建仓后将在这里展示。" : "No spot holdings yet."}</p>}
            {holdings.map(item => {
              const d = item.data;
              if (d.kind !== "holding") return null;
              const latest = operations.find(op => op.data.kind === "operation" && op.data.symbol.toUpperCase() === d.symbol.toUpperCase() && op.data.market === d.market);
              return <details key={item.id} className="border-t first:border-t-0">
                <summary className="grid cursor-pointer grid-cols-2 gap-3 px-5 py-4 text-sm hover:bg-muted/40 sm:grid-cols-[1.4fr_1fr_.8fr_1.3fr] sm:px-6">
                  <span><strong>{d.symbol}</strong><small className="mt-1 block text-muted-foreground">{[d.name, d.market].filter(Boolean).join(" · ")}</small></span>
                  <span>{d.currency} {d.average}</span><span>{d.allocation ? d.allocation + "%" : "—"}{d.allocationBasis && <small className="block text-muted-foreground">{d.allocationBasis}</small>}</span>
                  <span className="text-muted-foreground">{latest?.data.kind === "operation" ? <>{latest.data.action}<small className="block">{new Date(latest.data.occurredAt).toLocaleDateString(zh ? "zh-CN" : "en-US")}</small></> : "—"}</span>
                </summary>
                <div className="border-t bg-muted/20 px-5 py-4 text-sm leading-7"><strong>{zh ? "持有逻辑" : "Investment thesis"}</strong><p className="mt-1 whitespace-pre-wrap text-muted-foreground">{d.thesis || "—"}</p>
                  {operations.filter(op => op.data.kind === "operation" && op.data.symbol.toUpperCase() === d.symbol.toUpperCase() && op.data.market === d.market).map(op => {
                    const a = op.data; if (a.kind !== "operation") return null;
                    return <div key={op.id} className="mt-3 border-t border-dashed pt-3 text-muted-foreground"><span>{new Date(a.occurredAt).toLocaleString(zh ? "zh-CN" : "en-US", { timeZoneName: "short" })} · {a.action} · {a.currency} {a.price}</span>{a.reason && <p className="whitespace-pre-wrap">{a.reason}</p>}{a.imageKey && <div className="mt-3 max-w-lg"><SpotJournalImage id={op.id} title={a.symbol + " · " + a.action} /></div>}</div>;
                  })}
                </div>
              </details>;
            })}
          </div>
        </section>
        <div className="mt-9 grid gap-8 sm:grid-cols-2">
          <section><div className="border-b pb-4"><h2 className="font-serif text-xl">{sections[0][0]}</h2>
              {operations.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{zh ? "点击记录查看操作详情与配图" : "Select a record to view details and images"}</p>}
            </div>
            {operations.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{sections[0][1]}</p>}
            {operations.map(item => { const d = item.data; if (d.kind !== "operation") return null; return <details key={item.id} className="group border-b">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-4 text-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span><strong>{d.symbol}</strong> · {d.market} · {d.action}</span>
                <span className="flex shrink-0 items-center gap-2">{d.currency} {d.price}<ChevronDown size={16} aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-180" /></span>
              </summary>
              <div className="space-y-2 pb-4 text-sm leading-6 text-muted-foreground"><p>{new Date(d.occurredAt).toLocaleString(zh ? "zh-CN" : "en-US", { timeZoneName: "short" })}</p>{d.quantity && <p>{zh ? "数量" : "Quantity"}：{d.quantity}</p>}{d.adjustment && <p className="whitespace-pre-wrap">{zh ? "仓位比例" : "Position adjustment"}：{d.adjustment}</p>}{d.reason && <p className="whitespace-pre-wrap">{zh ? "操作理由" : "Reason"}：{d.reason}</p>}{d.reflection && <p className="whitespace-pre-wrap">{d.reflection}</p>}{d.imageKey && <div className="max-w-lg"><SpotJournalImage id={item.id} title={d.symbol + " · " + d.action} /></div>}</div>
            </details>; })}
          </section>
          <section><h2 className="border-b pb-4 font-serif text-xl">{sections[1][0]}</h2>
            {closed.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{sections[1][1]}</p>}
            {closed.map(item => { const d = item.data; if (d.kind !== "holding") return null; return <details key={item.id} className="border-b"><summary className="flex cursor-pointer justify-between gap-3 py-4 text-sm"><span><strong>{d.symbol}</strong> · {d.market}</span><span>{d.currency} {d.average}</span></summary><p className="whitespace-pre-wrap pb-4 text-sm text-muted-foreground">{d.thesis || "—"}</p></details>; })}
          </section>
        </div>
        <section className="mt-3"><h2 className="border-b pb-4 font-serif text-xl">{sections[2][0]}</h2>
          {reviews.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{sections[2][1]}</p>}
          {reviews.map(item => { const d = item.data; if (d.kind !== "review") return null; return <details key={item.id} className="border-b"><summary className="flex cursor-pointer justify-between gap-3 py-4 text-sm"><span>{d.month} · {d.scope}</span><span>{d.returnRate === "" ? "—" : d.returnRate + "%"}</span></summary><p className="whitespace-pre-wrap pb-4 text-sm leading-7 text-muted-foreground">{d.notes || "—"}</p></details>; })}
        </section>
        {images.length > 0 && <section className="mt-6">
          <h2 className="border-b pb-4 font-serif text-xl">{zh ? "社群图片" : "Community images"}</h2>
          <div className="grid gap-5 pt-5 sm:grid-cols-2">{images.map(item => {
            const d = item.data; if (d.kind !== "image") return null;
            return <article key={item.id} className="rounded-lg border bg-card p-4">
              <h3 className="mb-3 text-base font-medium">{d.title}</h3>
              <SpotJournalImage id={item.id} title={d.title} />
              {d.notes && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{d.notes}</p>}
            </article>;
          })}</div>
        </section>}
        </>}
        <footer className="border-t pt-5 text-xs leading-relaxed text-muted-foreground">
          <p>{zh ? "本站内容仅供学习与交流，不构成投资建议。投资有风险，请独立判断。" : "Content is for learning and discussion only and is not investment advice."}</p>
          <div className="mt-4"><Changelog /></div>
        </footer>
      </div>
    </main>
  );
}
