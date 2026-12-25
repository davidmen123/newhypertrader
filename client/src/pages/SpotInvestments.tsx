import { Link } from "wouter";
import AccountMenu from "@/components/AccountMenu";
import BrandLogo from "@/components/BrandLogo";
import TradingRecordsMenu from "@/components/TradingRecordsMenu";
import { useLang } from "@/contexts/LangContext";

export default function SpotInvestments() {
  const { lang } = useLang();
  const zh = lang === "zh";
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
        <section className="mt-9" aria-labelledby="spot-holdings">
          <h2 id="spot-holdings" className="font-serif text-2xl">{zh ? "当前持仓" : "Current holdings"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{zh ? "记录现货持仓及投资思考" : "Positions and investment notes"}</p>
          <div className="mt-5 overflow-hidden rounded-lg border bg-card">
            <div className="hidden grid-cols-[1.4fr_1fr_.8fr_1.3fr] gap-4 border-b bg-muted/50 px-6 py-3 text-xs text-muted-foreground sm:grid">
              <span>{zh ? "标的／市场" : "Asset / market"}</span><span>{zh ? "持仓均价" : "Average cost"}</span><span>{zh ? "仓位" : "Position"}</span><span>{zh ? "最近操作" : "Latest activity"}</span>
            </div>
            <p className="px-5 py-12 text-center text-sm text-muted-foreground">{zh ? "暂无现货持仓，后续建仓后将在这里展示。" : "No spot holdings yet."}</p>
          </div>
        </section>
        <div className="mt-9 grid gap-8 sm:grid-cols-2">
          {sections.slice(0, 2).map(([title, empty]) => (
            <section key={title}>
              <h2 className="border-b pb-4 font-serif text-xl">{title}</h2>
              <p className="py-10 text-center text-sm text-muted-foreground">{empty}</p>
            </section>
          ))}
        </div>
        <section className="mt-3">
          <h2 className="border-b pb-4 font-serif text-xl">{sections[2][0]}</h2>
          <p className="py-10 text-center text-sm text-muted-foreground">{sections[2][1]}</p>
        </section>
        <footer className="border-t pt-5 text-xs leading-relaxed text-muted-foreground">
          {zh ? "本站内容仅供学习与交流，不构成投资建议。投资有风险，请独立判断。" : "Content is for learning and discussion only and is not investment advice."}
        </footer>
      </div>
    </main>
  );
}
