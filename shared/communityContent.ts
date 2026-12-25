import { z } from "zod";

export const communityFields = [
  {
    "zh": "「温格私享VIP」",
    "en": "Wenge Private VIP"
  },
  {
    "zh": "农民模式",
    "en": "Farmer Mode"
  },
  {
    "zh": "中长期投资",
    "en": "Long-term investing"
  },
  {
    "zh": "什么时候值得长期持有？",
    "en": "When is an asset worth holding?"
  },
  {
    "zh": "关注资产价值、市场周期和价格位置，在合适的阶段逐步布局，并随着基本面和市场环境的变化管理持仓。",
    "en": "We consider asset value, market cycles and price levels, build positions over time when appropriate, and manage them as fundamentals and market conditions change."
  },
  {
    "zh": "猎人模式",
    "en": "Hunter Mode"
  },
  {
    "zh": "主动交易",
    "en": "Active trading"
  },
  {
    "zh": "机会出现时，如何按计划行动？",
    "en": "How do you follow your plan when an opportunity appears?"
  },
  {
    "zh": "围绕价格结构和趋势寻找交易机会，提前制定进场、仓位和退出计划，并在交易后复盘。",
    "en": "We look for opportunities in price structure and trends, plan entries, position sizes and exits in advance, and review trades afterward."
  },
  {
    "zh": "寻找机会",
    "en": "Find opportunities"
  },
  {
    "zh": "当价格低估或出现重要机会时，结合市场环境寻找合适的买入时机。",
    "en": "When prices appear undervalued or notable opportunities arise, we consider the market environment and look for an appropriate entry."
  },
  {
    "zh": "管理仓位",
    "en": "Manage positions"
  },
  {
    "zh": "市场上涨过程中，根据价格结构和趋势变化管理持仓。",
    "en": "As markets rise, we manage positions in response to changes in price structure and trends."
  },
  {
    "zh": "动态调整",
    "en": "Adapt to change"
  },
  {
    "zh": "当价格明显偏高、市场结构发生变化或原有逻辑不再成立时，重新评估持仓。",
    "en": "When prices appear elevated, market structure changes, or the original thesis no longer holds, we reassess our positions."
  },
  {
    "zh": "控制风险",
    "en": "Control risk"
  },
  {
    "zh": "结合自身情况控制仓位和风险，不拘泥于单一工具或固定持仓周期。",
    "en": "We size positions and manage risk according to our circumstances, without being tied to one instrument or holding period."
  },
  {
    "zh": "实盘教学",
    "en": "Live account"
  },
  {
    "zh": "在看板查看持仓、成交和资金曲线，在群里了解每次调整的理由。",
    "en": "View positions, fills and the equity curve on the dashboard. Discuss the reasoning behind each change in the group."
  },
  {
    "zh": "内部私享会",
    "en": "Live sessions"
  },
  {
    "zh": "每月两期直播，分享市场观察、交易策略和工具，现场答疑。",
    "en": "Two live sessions each month cover markets, strategies and tools, with time for questions."
  },
  {
    "zh": "市场分析",
    "en": "Market notes"
  },
  {
    "zh": "非直播周，以图文梳理一周的市场变化和接下来值得关注的问题。",
    "en": "Between sessions, illustrated notes explain what changed this week and what to watch next."
  },
  {
    "zh": "视频课程",
    "en": "Video library"
  },
  {
    "zh": "课程中心收录近三年精选视频与交易决策体系课，可观看的课程以会员授权为准。",
    "en": "The library features selected videos from the past three years and the trading decision course. Access depends on your membership permissions."
  },
  {
    "zh": "社群交流",
    "en": "Discussion"
  },
  {
    "zh": "把交易计划和复盘带到群里交流，有疑问也可以联系温格或社群助理。",
    "en": "Share plans and trade reviews in the group or contact Wenge or the community assistant with questions."
  },
  {
    "zh": "从知道到做到，",
    "en": "Put knowledge into practice. "
  },
  {
    "zh": "建立自己的投资交易系统。",
    "en": "Build your own trading system."
  },
  {
    "zh": "我们的社群",
    "en": "Our community"
  },
  {
    "zh": "「温格私享VIP」是一个以市场周期和价格机会为核心的多资产投资社群。",
    "en": "Wenge Private VIP is a multi-asset investment community focused on market cycles and opportunities in price."
  },
  {
    "zh": "我们关注美股、加密货币、A 股和加密衍生品，在不同市场环境中寻找与自身能力、风险承受能力相匹配的投资和交易机会。",
    "en": "We follow US equities, cryptocurrencies, mainland Chinese equities and crypto derivatives, seeking opportunities suited to our abilities and risk tolerance across different market conditions."
  },
  {
    "zh": "现货投资是主要参与方式，衍生品是补充性的交易工具。",
    "en": "Spot investing is our primary approach, with derivatives used as a supplementary trading tool."
  },
  {
    "zh": "我们的投资理念",
    "en": "Our investment philosophy"
  },
  {
    "zh": "围绕市场价格与价值的周期性变化，我们寻找不同资产在不同阶段的投资机会，也重视持仓过程中的风险管理。",
    "en": "We seek opportunities across assets as prices and values move through cycles, while managing risk throughout the life of each position."
  },
  {
    "zh": "寻找机会、管理仓位、动态调整、控制风险。",
    "en": "Find opportunities. Manage positions. Adapt to change. Control risk."
  },
  {
    "zh": "两种模式，",
    "en": "Two approaches, "
  },
  {
    "zh": "一套投资交易体系",
    "en": "one trading system"
  },
  {
    "zh": "社群提供什么",
    "en": "What we offer"
  },
  {
    "zh": "谁可能不适合",
    "en": "Who this may not suit"
  },
  {
    "zh": "如果你期待短时间内快速翻身、追求短期暴富，或者只希望获得确定的买卖答案，这个社群可能不适合你。投资和交易都有风险，每位成员都需要结合自身情况独立决策。",
    "en": "This community may not suit you if you expect quick financial gains or simply want definitive buy and sell signals. Investing and trading involve risk. Each member must make independent decisions based on their circumstances."
  },
  {
    "zh": "了解与加入",
    "en": "Get in touch"
  },
  {
    "zh": "咨询会员权益、费用和加入方式，请在邮件中留下微信号。",
    "en": "For benefits, pricing and how to join, include your WeChat ID in your email."
  },
  {
    "zh": "社群内容仅供学习与交流，不构成投资建议。",
    "en": "For learning and discussion only. This is not investment advice."
  }
] as const;
export const contactEmailKey = "__contact_email";
export const communityKeys = new Set<string>([...communityFields.map(f => f.zh), contactEmailKey]);
export const communityContentSchema = z.record(z.string(), z.object({
  zh: z.string().max(5000),
  en: z.string().max(5000),
})).refine(value => Object.keys(value).every(key => communityKeys.has(key)), "未知内容字段").refine(value => !value[contactEmailKey] || z.string().email().safeParse(value[contactEmailKey].zh).success, "请填写有效的联系邮箱");
export type CommunityContent = z.infer<typeof communityContentSchema>;
export type CommunityRow = { id: number; draft: CommunityContent; published: CommunityContent; previous: CommunityContent | null; revision: number };
