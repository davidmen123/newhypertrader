import { ArrowLeft, ArrowUpRight, Moon, Sun } from "lucide-react";
import { Link } from "wouter";
import { useLang } from "@/contexts/LangContext";
import { useTheme } from "@/contexts/ThemeContext";

const section = "grid gap-y-5 border-b border-current/20 py-7 sm:py-9 md:grid-cols-[29%_1fr] md:gap-x-[3%]";
const heading = "mt-1 text-[clamp(20px,2.6vw,28px)] font-medium leading-relaxed";
const accent = "text-[#8a652d] dark:text-[#daba80]";
const caption = "font-mono text-[11px] tracking-[.16em] " + accent;
const copy = "text-[#4b5852] dark:text-[#c3cec7]";
const email = "pnlnotes@gmail.com";

export default function About() {
  const { lang, setLang } = useLang();
  const { theme, toggleTheme } = useTheme();
  const zh = lang === "zh";
  const t = (cn: string, en: string) => zh ? cn : en;
  const approaches = [
    {
      name: t("农民模式", "Farmer Mode"),
      focus: t("中长期投资", "Long-term investing"),
      question: t("什么时候值得长期持有？", "When is an asset worth holding?"),
      body: t("以美股和加密资产为例，结合市场周期、估值和价格走势，讨论何时布局、持有或退出。",
        "Using US stocks and crypto assets as examples, we look at market cycles, valuations and price trends to discuss when to enter, hold or exit."),
    },
    {
      name: t("猎人模式", "Hunter Mode"),
      focus: t("主动交易", "Active trading"),
      question: t("机会出现时，如何按计划行动？", "How do you follow your plan when an opportunity appears?"),
      body: t("跟踪一笔真实交易，看温格如何筛选机会、确定仓位、设置止损，再对照计划复盘。",
        "Follow a real trade as Wenge screens opportunities, sizes a position, sets a stop and reviews the outcome against the original plan."),
    },
  ];
  const offerings = [
    [t("实盘教学", "Live account"), t("在看板查看持仓、成交和资金曲线，在群里了解每次调整的理由。",
      "View positions, fills and the equity curve on the dashboard. Discuss the reasoning behind each change in the group.")],
    [t("内部私享会", "Live sessions"), t("每月两期直播，分享市场观察、交易策略和工具，现场答疑。",
      "Two live sessions each month cover markets, strategies and tools, with time for questions.")],
    [t("市场分析", "Market notes"), t("非直播周，以图文梳理一周的市场变化和接下来值得关注的问题。",
      "Between sessions, illustrated notes explain what changed this week and what to watch next.")],
    [t("视频课程", "Video library"), t("课程中心收录近三年精选视频与交易决策体系课，可观看的课程以会员授权为准。",
      "The library features selected videos from the past three years and the trading decision course. Access depends on your membership permissions.")],
    [t("社群交流", "Discussion"), t("把交易计划和复盘带到群里交流，有疑问也可以联系温格或社群助理。",
      "Share plans and trade reviews in the group or contact Wenge or the community assistant with questions.")],
  ];

  return (
    <div lang={zh ? "zh-CN" : "en"} className="min-h-dvh bg-[#faf9f3] text-[#173e32] dark:bg-[#12231f] dark:text-[#f0eee3]">
      <div className="mx-auto max-w-5xl px-5 text-sm leading-[1.85] sm:px-12 [&_h1]:[font-family:var(--song)] [&_h2]:[font-family:var(--song)] [&_h3]:[font-family:var(--song)]"
        style={{ "--song": '"Noto Serif SC", "Songti SC", STSong, Georgia, serif' } as React.CSSProperties}>
        <header className="flex min-h-16 items-center justify-between border-b border-current/20">
          <Link href="/" aria-label={t("返回首页", "Home")} className="flex items-center gap-2 text-2xl tracking-tight hover:opacity-75" style={{ fontFamily: "Georgia, serif" }}>
            <ArrowLeft size={15} />PnLNote
          </Link>
          <div className="flex items-center">
            <span className="mr-2 text-[13px] tracking-wider">{t("社群介绍", "About")}</span>
            <button className="grid size-11 place-items-center" onClick={toggleTheme} aria-label={t("切换明暗主题", "Toggle theme")}>
              {theme === "dark" ? <Sun size={16}/> : <Moon size={16}/>}
            </button>
            <button className="size-11 text-xs" onClick={() => setLang(zh ? "en" : "zh")} aria-label={t("切换到英文", "切换到中文")}>
              {zh ? "EN" : "中"}
            </button>
          </div>
        </header>
        <main>
          <div className="flex flex-col justify-between gap-3 border-b border-current py-8 sm:flex-row sm:items-center sm:py-12">
            <div>
              <small className={caption}>PRIVATE INVESTMENT CLUB</small>
              <h1 className="mt-1 text-[clamp(36px,5.4vw,60px)] font-semibold leading-snug tracking-[.045em]">
                {t("温格私享", "Wenge Private")}<em className={`ml-[.3em] text-[.58em] font-medium tracking-normal ${accent}`} style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>VIP</em>
              </h1>
            </div>
            <p className="text-base leading-[1.8] sm:mr-[3%] lg:text-xl" style={{ fontFamily: "var(--song)" }}>
              {t("从知道到做到，", "Put knowledge into practice. ")}<br className="hidden sm:block"/>{t("建立自己的投资交易系统。", "Build your own trading system.")}
            </p>
          </div>
          <section className={section}>
            <div>
              <small className={caption}>OUR APPROACH</small>
              <h2 className={heading}>{t("两种模式，", "Two approaches, ")}<br className="hidden md:block"/>{t("一套投资交易体系", "one trading system")}</h2>
            </div>
            <div className="divide-y divide-current/20">
              {approaches.map(item => (
                <article key={item.name} className="grid items-baseline gap-2 py-5 first:pt-0 last:pb-0 sm:grid-cols-[27%_1fr] sm:gap-x-[3%]">
                  <div className="flex flex-wrap items-baseline gap-x-3 sm:block">
                    <h3 className="text-[clamp(21px,2.3vw,26px)] font-medium leading-normal tracking-wide">{item.name}</h3>
                    <span className={`text-[13px] tracking-wider ${accent}`}>{item.focus}</span>
                  </div>
                  <div>
                    <h4 className="mb-1 text-base font-medium leading-relaxed">{item.question}</h4>
                    <p className={copy}>{item.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <section className={section}>
            <div><small className={caption}>MEMBERSHIP</small><h2 className={heading}>{t("社群提供什么", "What we offer")}</h2></div>
            <ol className="divide-y divide-current/20">
              {offerings.map(([name, body], index) => (
                <li key={name} className="grid grid-cols-[25px_1fr] items-baseline gap-x-2 gap-y-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[28px_22%_1fr]">
                  <span aria-hidden="true" className={`text-base italic ${accent}`} style={{fontFamily:"Georgia, serif"}}>{String(index + 1).padStart(2, "0")}</span>
                  <h3 className="text-[17px] font-semibold leading-relaxed">{name}</h3>
                  <p className={`col-start-2 sm:col-start-3 ${copy}`}>{body}</p>
                </li>
              ))}
            </ol>
          </section>
          <section className={section}>
            <div><small className={caption}>BEFORE YOU JOIN</small><h2 className={heading}>{t("谁可能不适合", "Who this may not suit")}</h2></div>
            <p className={`self-center ${copy}`}>{t("如果你期待短时间内快速翻身、追求短期暴富，或者只希望获得确定的买卖答案，这个社群可能不适合你。投资和交易都有风险，每位成员都需要结合自身情况独立决策。",
              "This community may not suit you if you expect quick financial gains or simply want definitive buy and sell signals. Investing and trading involve risk. Each member must make independent decisions based on their circumstances.")}</p>
          </section>
          <section className="flex flex-wrap items-center justify-between gap-4 border-b border-current/20 py-7 sm:py-9">
            <div>
              <h2 className={heading}>{t("了解与加入", "Get in touch")}</h2>
              <p className={copy}>{t("咨询会员权益、费用和加入方式，请在邮件中留下微信号。", "For benefits, pricing and how to join, include your WeChat ID in your email.")}</p>
            </div>
            <a href={`mailto:${email}`} className="inline-flex min-h-11 items-center gap-3 border-b border-[#b79966] text-xl lg:text-2xl" style={{fontFamily:"Georgia, serif"}}>
              {email}<ArrowUpRight size={18} className={accent}/>
            </a>
          </section>
        </main>
        <footer className={`flex flex-wrap justify-between gap-2 pt-5 pr-16 pb-16 text-xs ${copy}`}>
          <span>© PnLNote</span><span>{t("社群内容仅供学习与交流，不构成投资建议。", "For learning and discussion only. This is not investment advice.")}</span>
        </footer>
      </div>
    </div>
  );
}
