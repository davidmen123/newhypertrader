// Regenerates client/src/data/changelog.generated.ts from git history.
//
// Going forward, add a one-line Chinese summary trailer to any commit that
// should appear in the public changelog. The trailer prefix picks the SemVer
// bump (semver.org):
//
//   更新: 新增委托历史模块       → minor bump（新功能）
//   修复: 修复手机端注释不显示   → patch bump（问题修复）
//   重大: 站点导航与路由重构     → major bump（不兼容变更，minor/patch 归零）
//   Changelog-EN: Added order history        (optional; falls back to the zh line)
//
// Then run `node scripts/gen-changelog.mjs` (or `npm run changelog`) to refresh
// the generated file, and amend it into the same commit. Commits without either
// trailer are ignored, so routine refactors stay out of the changelog.
//
// The changelog is visitor-facing, so work on the private analytics dashboard
// (/analytics) is deliberately kept out of it: don't add a trailer to those
// commits. EXCLUDED_SHAS below covers the analytics commits that were trailered
// before this rule existed.
//
// Pre-convention history (before this trailer workflow existed) is backfilled
// by the SEED list below — one condensed line per release.

import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Oldest → newest. The last entry's version is the base for auto-increment.
const SEED = [
  { version: "1.0.0", date: "2026-07-01", zh: "接入实盘账户，看板上线", en: "Live account dashboard launched" },
  { version: "1.1.0", date: "2026-07-02", zh: "新增昼夜主题与损益周期切换", en: "Added theme toggle and PnL ranges" },
  { version: "1.2.0", date: "2026-07-03", zh: "扩充行情指数与交易绩效指标", en: "More market tickers and trade metrics" },
  { version: "1.3.0", date: "2026-07-05", zh: "首页重设计并支持多币种计价", en: "Hero redesign and multi-currency equity" },
  { version: "1.4.0", date: "2026-07-06", zh: "新增可折叠委托历史模块", en: "Added collapsible order history" },
  { version: "1.5.0", date: "2026-07-07", zh: "修复损益曲线并新增累积资金费", en: "PnL range fixes and net funding stat" },
];

// Analytics-dashboard commits that carry a 更新 trailer from before the
// "keep /analytics out of the changelog" rule. Listed by SHA so the trailers
// can stay in git history untouched.
const EXCLUDED_SHAS = new Set([
  "37f98db", // 新增网站访问统计功能
  "5fe37cc", // 新增网站访问统计可视化页面
  "457aee6", // 添加自动数据库迁移支持
  "dec04c8", // 添加浏览器分布、访问时段、地理分布、实时访客功能
  "d99891e", // IP地址自动转换为省份名称
  "95928d6", // 添加自动刷新机制和手动刷新按钮
  "54fb847", // 修复访问统计与计数的数据库故障
  "479dbdf", // 修复访问统计重复上报
  "9b49c8b", // 精简访问统计相关版本日志
  "242844b", // 个人助手技术状态小幅补充，不单独发布版本日志
  "659667b", // 持仓字段调整的旧 trailer，不重复发布版本日志
  "72c0001", // 持仓字段调整的旧 trailer，不重复发布版本日志
  "0afa46e", // 个人助手技术观察字段的小幅扩展，不单独发布版本日志
  "2eae1cb", // 持仓字段调整的旧 trailer，不重复发布版本日志
  "9df302a", // 持仓字段调整的旧 trailer，不重复发布版本日志
]);

// Changes after the last deployed public release (1.61.0) were committed
// before the next deployment. Collapse them into the next public release
// instead of exposing every internal commit as a separate version.
const COLLAPSED_UNRELEASED_SHAS = new Set([
  "b1a6a7f", "1864441", "3321e84", "13e6e64", "d5b5bd8", "daaed8c",
  "226c616", "9c1d8bb", "a34c487", "2764b20", "712955a", "4a49651",
  "1a8338e", "b2b3b40", "60e6bfa", "39df9f4", "fd61e0d", "26f71cc",
  "6d39928", "5878a70", "f028a85", "d5efd1d", "47009ed", "247d030",
  "d9720bb", "53c2d17", "f1ee806",
]);

// Entries whose committed trailer overran the 15-character Chinese limit, or
// read too much like an internal commit note. Rewritten here (keyed by SHA) so
// the original commit messages stay untouched. Keep new zh text <= 15 chars.
const OVERRIDES = new Map([
  ["8bb369f", { zh: "仓位计算器新增反推风险计算模块", en: "Added a reverse risk calculation module to the position calculator" }],
  ["bd1a172", { zh: "复盘模式新增进场标签及改进点等", en: "Added entry tags and improvement points to review mode" }],
  ["56a4c18", { zh: "复盘模式新增进场标签及改进点等", en: "Added entry tags and improvement points to review mode" }],
  ["5c942dd", { zh: "复盘模式新增进场标签及改进点等", en: "Added entry tags and improvement points to review mode" }],
  ["e623d5e", { zh: "复盘模式新增悬停卡片及R指标与关联开仓", en: "Added hover cards, R metrics and linked entries to review mode" }],
  ["acba0c0", { zh: "增加复盘模式及对应组件", en: "Added review mode and related components" }],
  ["0ad15fc", { zh: "修正交易绩效指标统计结果", en: "Fixed trade performance metric calculations" }],
  ["16de62e", { zh: "修正统一账户可用余额计算逻辑", en: "Fixed unified account available balance calculation logic" }],
  ["68dab2d", { zh: "新增访问页", en: "Added access page" }],
  ["c361f1a", { zh: "行情新增日经与韩国指数", en: "Added Nikkei and KOSPI tickers" }],
  ["2a3b5cf", { zh: "行情卡新增EMA20与RSI", en: "Added EMA20 and RSI to ticker cards" }],
  ["2432f1f", { zh: "实时更新指示移至标题栏", en: "Moved the live indicator to the header" }],
  ["dab2cf2", { zh: "账户概览补充绩效指标", en: "Added performance metrics to the overview" }],
  ["a51ed29", { zh: "成交与持仓展示对齐交易所", en: "Aligned trade and position views with the exchange" }],
  ["0f7945f", { zh: "行情新增ETH与恒生指数", en: "Added ETH and Hang Seng tickers" }],
  ["663bf7a", { zh: "经济日历新增周月切换", en: "Added week/month toggle to the calendar" }],
  ["493e154", { zh: "补充经济事件中文翻译", en: "Added Chinese translations for more events" }],
  ["845ff08", { zh: "经济日历新增状态筛选", en: "Added a status filter to the calendar" }],
  ["87ca55c", { zh: "补全PPI等事件翻译", en: "Completed translations for PPI and more" }],
  ["5ea4ae3", { zh: "经济事件支持智能翻译", en: "Smarter economic-event translation" }],
  ["913116a", { zh: "事件翻译保留人名地名", en: "Translation keeps names and places in English" }],
  ["0ceeff6", { zh: "本月视图补全整月事件", en: "Month view now fetches the full month" }],
  ["6a9b1d9", { zh: "本月范围改为完整月份", en: "Month range spans the whole month" }],
  ["a53efaa", { zh: "本周范围改为周一至周日", en: "Week range runs Monday to Sunday" }],
  ["f48238f", { zh: "公布状态改按事件时间", en: "Publish status now follows event time" }],
  ["74dc6c5", { zh: "页面UI优化", en: "Page UI refinements" }],
  ["6e88fd3", { zh: "常见问题优化", en: "FAQ refinements" }],
  ["0fe9f42", { zh: "持仓明细新增止盈止损等字段", en: "Added take-profit and stop-loss fields to positions" }],
  ["ca49ea7", { zh: "持仓明细新增止盈止损等字段", en: "Added take-profit and stop-loss fields to positions" }],
]);

// Bump-kind corrections (keyed by SHA) for entries released before the
// 更新/修复 trailer split existed — e.g. a fix that went out with a 更新
// trailer and took a minor it shouldn't have. Keeps commit messages untouched.
const KIND_OVERRIDES = new Map([
  ["5d08245", "patch"], // 修复手机端注释不显示
]);

function matchTrailer(body, regex) {
  const match = body.match(regex);
  return match ? match[1].trim() : null;
}

function readTrailerCommits() {
  let raw = "";
  try {
    // Record sep = \x1e, field sep = \x1f. Fields: short sha, date, full body.
    raw = execSync("git log --reverse --date=short --format=%h%x1f%ad%x1f%B%x1e", {
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch {
    return [];
  }

  const commits = [];
  for (const record of raw.split("\x1e")) {
    const trimmed = record.trim();
    if (!trimmed) continue;
    const [sha, date, ...rest] = trimmed.split("\x1f");
    if (!date || rest.length === 0) continue;
    const body = rest.join("\x1f");
    const shortSha = sha.trim();
    if (EXCLUDED_SHAS.has(shortSha) || COLLAPSED_UNRELEASED_SHAS.has(shortSha)) continue;
    // SemVer bump kind: 更新: = feature → minor, 修复: = fix → patch,
    // 重大: = breaking → major. 更新: is matched anywhere (subject or body)
    // because the earliest convention used single-line "更新: ..." subjects.
    // 修复:/重大: only count in the body — otherwise routine "修复: ..."
    // subjects (this repo's commit style) would flood the public changelog.
    // On conflicts the highest severity wins: 重大 > 更新 > 修复.
    const bodyAfterSubject = body.split("\n").slice(1).join("\n");
    const breaking = matchTrailer(bodyAfterSubject, /^重大[:：]\s*(.+)$/m);
    const feature = matchTrailer(body, /^更新[:：]\s*(.+)$/m);
    const fix = matchTrailer(bodyAfterSubject, /^修复[:：]\s*(.+)$/m);
    const zh = breaking ?? feature ?? fix;
    if (!zh) continue;
    const kind = KIND_OVERRIDES.get(shortSha) ?? (breaking ? "major" : feature ? "minor" : "patch");
    const en = matchTrailer(bodyAfterSubject, /^Changelog-EN[:：]\s*(.+)$/im) || zh;
    const override = OVERRIDES.get(shortSha);
    commits.push({
      date: date.trim(),
      kind,
      zh: override?.zh ?? zh,
      en: override?.en ?? en,
    });
  }
  return commits;
}

function bumpVersion(version, kind) {
  const [major, minor, patch] = version.split(".").map(Number);
  if (kind === "major") return `${major + 1}.0.0`;
  if (kind === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function build() {
  const entries = [...SEED];
  let version = SEED[SEED.length - 1].version;

  // Collapse consecutive commits with the same summary (e.g. an amended commit
  // that also lingers in history) so a version isn't logged twice.
  let previousZh = null;
  for (const commit of readTrailerCommits()) {
    if (commit.zh === previousZh) continue;
    previousZh = commit.zh;
    version = bumpVersion(version, commit.kind);
    entries.push({ version, date: commit.date, zh: commit.zh, en: commit.en });
  }

  // Keep the public changelog aligned with the user's deployed baseline. All
  // internal releases after 1.62.0 are intentionally consolidated into
  // explicitly approved public releases instead of exposing every small
  // implementation commit as a separate version.
  const baselineIndex = entries.findIndex((entry) => entry.version === "1.62.0");
  if (baselineIndex >= 0) {
    return [
      ...entries.slice(0, baselineIndex + 1),
      {
        version: "1.62.1",
        date: "2026-08-08",
        zh: "损益历史新增周期自定义，复盘模式字段与交易节点优化",
        en: "Added custom PnL ranges and optimized review fields and trade nodes",
      },
      {
        version: "1.63.0",
        date: "2026-09-08",
        zh: "仓位明细中优化排序及增加观察仓标签",
        en: "Optimized position sorting and added observation-position labels",
      },
      {
        version: "1.64.0",
        date: "2026-09-26",
        zh: "持仓明细新增现货及展示优化",
        en: "Added spot holdings and refined position display",
      },
      {
        version: "1.65.0",
        date: "2026-09-26",
        zh: "个人助手新增股票与合约箱体扫描模式",
        en: "Added stock and futures consolidation scan modes to the personal assistant",
      },
      {
        version: "1.66.0",
        date: "2026-12-03",
        zh: "课程中心会员邮箱登录上线",
        en: "Launched member email login in the course center",
      },
      {
        version: "1.67.0",
        date: "2026-12-04",
        zh: "首页新增导航菜单",
        en: "Added homepage navigation menu",
      },
      {
        version: "2.0.0",
        date: "2026-12-22",
        zh: "全新设计会员登录首页及看板简化",
        en: "Redesigned the member sign-in page and simplified the dashboard",
      },
      {
        version: "2.1.0",
        date: "2026-12-22",
        zh: "主题切换和退出统一放入账户菜单",
        en: "Moved theme switching and sign-out into the account menu",
      },
      {
        version: "2.2.0",
        date: "2026-12-25",
        zh: "新增现货投资实录页面",
        en: "Added the spot investment journal page",
      },
    ].reverse();
  }

  // Newest first for display.
  return entries.reverse();
}

const displayEntries = build();

const header = `// AUTO-GENERATED by scripts/gen-changelog.mjs — do not edit by hand.
// Add a trailer to a commit, then run \`npm run changelog\` to refresh this file:
//   更新: <中文一句话>  → minor bump（新功能）
//   修复: <中文一句话>  → patch bump（问题修复）
//   重大: <中文一句话>  → major bump（不兼容变更）
//   Changelog-EN: <English>  (optional; falls back to the zh line)

export interface ChangelogEntry {
  version: string;
  date: string;
  zh: string;
  en: string;
}

export const CHANGELOG: ChangelogEntry[] = ${JSON.stringify(displayEntries, null, 2)};
`;

const outPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "client/src/data/changelog.generated.ts"
);
writeFileSync(outPath, header);
console.log(`Wrote ${displayEntries.length} changelog entries → ${outPath}`);
