import { Crosshair, Sprout } from "lucide-react";
import { useLang } from "@/contexts/LangContext";
import PageShell from "@/components/PageShell";

const offerings = [
  { zh: "实盘观察与策略同步", en: "Live account and strategy updates", body: "通过社群专属实盘网站，观察个人交易的记录与过程。针对市场机会，社群内会同步个人实盘策略及背后的思考。", english: "Follow the teaching account and the reasoning behind personal trading strategies shared with the community." },
  { zh: "每月两期私享直播", en: "Two private live sessions each month", body: "围绕投资、交易、策略和工具开展专题分享，并结合成员的问题进行答疑。已发布的课程回放可在会员中心观看。", english: "Explore investment, trading, strategies and tools through live sessions and Q&A. Published replays are available in the member center." },
  { zh: "非直播周的市场分析", en: "Market analysis between sessions", body: "在非直播周，通过图文整理一周市场状况和个人思考，为成员提供持续观察市场的视角。", english: "Written market observations and personal reflections provide a continuing perspective between live sessions." },
  { zh: "体系课与历史内容", en: "Structured course and archive", body: "猎人模式包含完整的交易决策体系课。社群还提供知识星球的历史内容，方便成员按自己的节奏学习和回顾。", english: "Hunter Mode includes the trading decision course. Members can also revisit the community's Knowledge Planet archive." },
  { zh: "社群交流与答疑", en: "Community discussion and questions", body: "投资交易过程中遇到疑问，可以在社群内交流，或联系温格及小助手。", english: "Discuss questions with the community or contact Wenge and the assistant." },
];
const modes = [
  { icon: Sprout, image: "/images/mode-farmer.png", zh: "农民模式", en: "Farmer Mode", subtitle: "在关键节点做关键决策", subEn: "Make key decisions at key moments", body: "面向偏中长期投资的成员，关注加密资产、美股等核心资产。结合周期、估值、价格结构和市场环境，思考布局与退出的时机。它更注重耐心等待，而不是频繁操作。", english: "For members focused on medium- and long-term investing, considering cycles, valuation, price structure and market conditions when planning entries and exits." },
  { icon: Crosshair, image: "/images/mode-hunter.png", zh: "猎人模式", en: "Hunter Mode", subtitle: "在实战中练习交易体系", subEn: "Practice a trading system in real markets", body: "面向希望系统学习主动交易的成员。围绕实际行情，观察一笔交易如何经历机会筛选、制定计划、入场、仓位管理、退出和复盘，逐步建立独立决策能力。", english: "For members studying active trading: follow opportunities from selection and planning through execution, position management, exit and review." },
];

export default function About() {
  const { lang } = useLang();
  const zh = lang === "zh";
  return (
    <PageShell title={zh ? "温格私享 VIP" : "Wenge Private VIP"} subtitle={zh ? "从认知到行动，建立自己的投资交易系统。" : "From understanding to action: build your own investment and trading system."}>
      <section className="border-b pb-8 mb-8 space-y-4 text-sm leading-8 text-muted-foreground">
        <p>{zh ? "温格私享 VIP 是一个以实战为导向的投资交易社群。我们围绕不同的投资风格，提供中长期投资和主动交易两种陪伴方式。" : "Wenge Private VIP is a practice-oriented investment and trading community, with separate paths for longer-term investing and active trading."}</p>
        <p>{zh ? "在这里，你可以观察真实交易如何从机会筛选、制定计划走向执行与复盘，也可以通过专题课程、市场分析和交流，逐步形成自己的判断与规则。" : "Observe how trading decisions move from opportunity selection and planning to execution and review, and develop your own judgment through courses, market analysis and discussion."}</p>
      </section>
      <section className="mb-10">
        <h2 className="text-2xl font-light mb-5">{zh ? "社群提供什么" : "What the community offers"}</h2>
        <div className="grid gap-x-8 sm:grid-cols-2">
          {offerings.map(item => <div key={item.en} className="border-t py-4"><h3 className="text-base mb-2">{zh ? item.zh : item.en}</h3><p className="text-sm leading-7 text-muted-foreground">{zh ? item.body : item.english}</p></div>)}
        </div>
      </section>
      <section className="mb-10">
        <h2 className="text-2xl font-light mb-5">{zh ? "两种模式，不同节奏" : "Two approaches, different rhythms"}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {modes.map(mode => <article key={mode.en} className="glass-card overflow-hidden"><img src={mode.image} alt={zh ? mode.zh : mode.en} className="w-full block" loading="lazy" /><div className="p-5 sm:p-6"><h3 className="text-xl font-light flex items-center gap-2"><mode.icon size={18} style={{ color: "rgb(185 151 77)" }} />{zh ? mode.zh : mode.en}</h3><p className="mt-2 text-sm" style={{ color: "rgb(185 151 77)" }}>{zh ? mode.subtitle : mode.subEn}</p><p className="mt-4 text-sm leading-7 text-muted-foreground">{zh ? mode.body : mode.english}</p></div></article>)}
        </div>
      </section>
      <section className="border-t pt-8 mb-10"><h2 className="text-2xl font-light mb-5">{zh ? "社群的特点" : "Our approach"}</h2><ul className="space-y-3 text-sm leading-7 text-muted-foreground">{(zh ? ["实战过程可观察：关注交易前后的判断、执行与复盘。", "两种模式可选择：根据自己的时间、风格和需求选择适合的板块。", "持续学习与交流：专题直播、图文分析和社群讨论相互结合。", "重视独立判断：理解决策过程，逐步建立自己的规则。"] : ["Observe real decisions, execution and review.", "Choose an approach that fits your time and style.", "Learn through sessions, analysis and discussion.", "Build independent judgment and your own rules."]).map(item => <li key={item}>· {item}</li>)}</ul></section>
      <section className="border-t pt-8 mb-10"><h2 className="text-2xl font-light mb-4">{zh ? "谁可能不适合" : "Who this may not suit"}</h2><p className="text-sm leading-8 text-muted-foreground">{zh ? "如果你期待短时间内快速翻身、追求短期暴富，或者只希望获得确定的买卖答案，这个社群可能不适合你。投资和交易都有风险，每位成员都需要结合自身情况独立决策。" : "This community may not suit those seeking quick riches or certain buy and sell answers. Investing and trading involve risk; make decisions based on your own circumstances."}</p></section>
      <section className="border-t pt-8"><h2 className="text-2xl font-light mb-4">{zh ? "了解与加入" : "Learn more and join"}</h2><p className="text-sm leading-8 text-muted-foreground">{zh ? "如果你想了解两种模式的具体权益、费用与加入方式，可以发送邮件并留下你的微信联系方式。" : "For details on benefits, pricing and joining, send an email and include your WeChat contact."}</p><a href="mailto:pnlnotes@gmail.com" className="inline-block mt-4 text-sm underline underline-offset-4" style={{ color: "rgb(185 151 77)" }}>pnlnotes@gmail.com</a></section>
    </PageShell>
  );
}
