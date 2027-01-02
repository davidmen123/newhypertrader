import Changelog from "@/components/Changelog";
import { useEffect, useState } from "react";
import { memberClient } from "@/components/courses/MemberLogin";
import { type CommunityContent, contactEmailKey } from "@shared/communityContent";
import BrandLogo from "@/components/BrandLogo";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { useLang } from "@/contexts/LangContext";
import AccountMenu from "@/components/AccountMenu";

const section = "grid gap-y-5 border-b border-current/20 py-7 sm:py-9 md:grid-cols-[29%_1fr] md:gap-x-[3%]";
const heading = "mt-1 text-[clamp(20px,2.6vw,28px)] font-medium leading-relaxed";
const accent = "text-[#8a652d] dark:text-[#daba80]";
const caption = "font-mono text-[11px] tracking-[.16em] " + accent;
const copy = "text-[#4b5852] dark:text-[#c3cec7]";
const defaultEmail = "pnlnotes@gmail.com";

export default function About({ preview = false }: { preview?: boolean }) {
  const { lang } = useLang();
  const zh = lang === "zh";
  const [content, setContent] = useState<CommunityContent>({});
  const [admin, setAdmin] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  useEffect(() => {
    let active = true;
    const request = preview ? memberClient.communityContent.admin.query().then(row => row.draft) : memberClient.communityContent.published.query();
    request.then(value => { if (active) setContent(value); }).catch(() => { if (active && preview) setPreviewError(true); });
    memberClient.courses.members.status.query().then(value => { if (active) setAdmin(value.member?.role === "admin"); }).catch(() => {});
    return () => { active = false; };
  }, [preview]);
  const t = (cn: string, en: string) => (zh ? content[cn]?.zh : content[cn]?.en) ?? (zh ? cn : en);
  const email = content[contactEmailKey]?.zh || defaultEmail;
  const approaches = [
    {
      name: t("农民模式", "Farmer Mode"),
      focus: t("中长期投资", "Long-term investing"),
      question: t("什么时候值得长期持有？", "When is an asset worth holding?"),
      body: t("关注资产价值、市场周期和价格位置，在合适的阶段逐步布局，并随着基本面和市场环境的变化管理持仓。",
        "We consider asset value, market cycles and price levels, build positions over time when appropriate, and manage them as fundamentals and market conditions change."),
    },
    {
      name: t("猎人模式", "Hunter Mode"),
      focus: t("主动交易", "Active trading"),
      question: t("机会出现时，如何按计划行动？", "How do you follow your plan when an opportunity appears?"),
      body: t("围绕价格结构和趋势寻找交易机会，提前制定进场、仓位和退出计划，并在交易后复盘。",
        "We look for opportunities in price structure and trends, plan entries, position sizes and exits in advance, and review trades afterward."),
    },
  ];
  const principles = [
    [t("寻找机会", "Find opportunities"), t("当价格低估或出现重要机会时，结合市场环境寻找合适的买入时机。", "When prices appear undervalued or notable opportunities arise, we consider the market environment and look for an appropriate entry.")],
    [t("管理仓位", "Manage positions"), t("市场上涨过程中，根据价格结构和趋势变化管理持仓。", "As markets rise, we manage positions in response to changes in price structure and trends.")],
    [t("动态调整", "Adapt to change"), t("当价格明显偏高、市场结构发生变化或原有逻辑不再成立时，重新评估持仓。", "When prices appear elevated, market structure changes, or the original thesis no longer holds, we reassess our positions.")],
    [t("控制风险", "Control risk"), t("结合自身情况控制仓位和风险，不拘泥于单一工具或固定持仓周期。", "We size positions and manage risk according to our circumstances, without being tied to one instrument or holding period.")],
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
    <div lang={zh ? "zh-CN" : "en"} className="min-h-dvh bg-[#faf9f3] text-[#173e32] dark:bg-background dark:text-[#f0eee3]">
      <div className="mx-auto max-w-5xl px-5 text-sm leading-[1.85] sm:px-12 [&_h1]:[font-family:var(--song)] [&_h2]:[font-family:var(--song)] [&_h3]:[font-family:var(--song)]"
        style={{ "--song": '"Noto Serif SC", "Songti SC", STSong, Georgia, serif' } as React.CSSProperties}>
        <header className="flex min-h-16 items-center justify-between border-b border-current/20">
          <Link href="/" aria-label={t("返回首页", "Home")} className="flex items-center gap-2 text-2xl tracking-tight hover:opacity-75" style={{ fontFamily: "Georgia, serif" }}>
            <ArrowLeft size={15} /><BrandLogo />
          </Link>
          <div className="flex items-center">
            <span className="mr-2 text-[13px] tracking-wider">{t("社群介绍", "About")}</span>
            <AccountMenu />
          </div>
        </header>
        <main>
          {preview && <p className="mt-5 text-sm">{previewError ? "无法加载草稿，请确认管理员权限。" : "草稿预览，会员不会看到此版本。"} <Link href="/about/admin" className="underline">返回编辑</Link></p>}
          {admin && !preview && <div className="mt-5 flex justify-end"><Link href="/about/admin" className="rounded-md border px-4 py-2 text-sm hover:bg-muted">编辑社群介绍 →</Link></div>}
          <div className="flex flex-col justify-between gap-3 border-b border-current py-8 sm:flex-row sm:items-center sm:py-12">
            <div>
              <small className={caption}>PRIVATE INVESTMENT CLUB</small>
              <h1 className="mt-1 text-[clamp(36px,5.4vw,60px)] font-semibold leading-snug tracking-[.045em]">
                {(zh ? content["「温格私享VIP」"]?.zh : content["「温格私享VIP」"]?.en) !== undefined
                  ? t("「温格私享VIP」", "Wenge Private VIP")
                  : <>{zh ? "「温格私享" : "Wenge Private"}<em className={`ml-[.3em] text-[.58em] font-medium tracking-normal ${accent}`} style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>VIP</em>{zh && "」"}</>}
              </h1>
            </div>
            <p className="text-base leading-[1.8] sm:mr-[3%] lg:text-xl" style={{ fontFamily: "var(--song)" }}>
              {t("从知道到做到，", "Put knowledge into practice. ")}<br className="hidden sm:block"/>{t("建立自己的投资交易系统。", "Build your own trading system.")}
            </p>
          </div>
          <section className={section}>
            <div><small className={caption}>OUR COMMUNITY</small><h2 className={heading}>{t("我们的社群", "Our community")}</h2></div>
            <div className={`space-y-3 ${copy}`}>
              <p>{t("「温格私享VIP」是一个以市场周期和价格机会为核心的多资产投资社群。", "Wenge Private VIP is a multi-asset investment community focused on market cycles and opportunities in price.")}</p>
              <p>{t("我们关注美股、加密货币、A 股和加密衍生品，在不同市场环境中寻找与自身能力、风险承受能力相匹配的投资和交易机会。", "We follow US equities, cryptocurrencies, mainland Chinese equities and crypto derivatives, seeking opportunities suited to our abilities and risk tolerance across different market conditions.")}</p>
              <p className="font-medium text-foreground">{t("现货投资是主要参与方式，衍生品是补充性的交易工具。", "Spot investing is our primary approach, with derivatives used as a supplementary trading tool.")}</p>
            </div>
          </section>
          <section className={section}>
            <div><small className={caption}>INVESTMENT PHILOSOPHY</small><h2 className={heading}>{t("我们的投资理念", "Our investment philosophy")}</h2></div>
            <div>
              <p className={copy}>{t("围绕市场价格与价值的周期性变化，我们寻找不同资产在不同阶段的投资机会，也重视持仓过程中的风险管理。", "We seek opportunities across assets as prices and values move through cycles, while managing risk throughout the life of each position.")}</p>
              <dl className="mt-5 divide-y divide-current/20">
                {principles.map(([name, body]) => (
                  <div key={name} className="grid gap-1 py-3 sm:grid-cols-[22%_1fr] sm:gap-x-4">
                    <dt className="font-medium">{name}</dt><dd className={copy}>{body}</dd>
                  </div>
                ))}
              </dl>
              <p className={`mt-5 font-medium ${accent}`}>{t("寻找机会、管理仓位、动态调整、控制风险。", "Find opportunities. Manage positions. Adapt to change. Control risk.")}</p>
            </div>
          </section>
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
          <span>© PnLNote</span><span>{t("社群内容仅供学习与交流，不构成投资建议。", "For learning and discussion only. This is not investment advice.")}</span><Changelog />
        </footer>
      </div>
    </div>
  );
}
