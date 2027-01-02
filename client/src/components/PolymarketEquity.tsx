import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { fillEquityGaps } from "@/lib/fillEquityGaps";
import { monthlyEquity } from "@/lib/monthlyEquity";
import { polymarketMetrics } from "@/lib/polymarketMetrics";
import { periodReturn } from "@/lib/periodReturn";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const money = (value: number) =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const date = (value: number) =>
  new Date(value).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
// Polygon transfer 0x2b424ffa…: USDC.e received by the account on 2026-04-22.
const INITIAL_DEPOSIT = 999.730035;
type CurveMode = "equity" | "return" | "nav";
const MODES: { id: CurveMode; label: string }[] = [
  { id: "equity", label: "余额净值" },
  { id: "return", label: "净收益率" },
  { id: "nav", label: "净值系数" },
];
const showCurveValue = (value: number, mode: CurveMode) =>
  mode === "equity"
    ? `${money(value)} USD`
    : mode === "return"
      ? `${value.toFixed(2)}%`
      : value.toFixed(4);
const curveValue = (equity: number, mode: CurveMode) =>
  mode === "equity"
    ? equity
    : mode === "return"
      ? (equity / INITIAL_DEPOSIT - 1) * 100
      : equity / INITIAL_DEPOSIT;

export default function PolymarketEquity() {
  const history = trpc.polymarket.history.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  const positions = trpc.polymarket.positions.useQuery(undefined, { refetchInterval: 60_000, retry: false });
  const closed = trpc.polymarket.closedStats.useQuery(undefined, { refetchInterval: 300_000, retry: false });
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<CurveMode>("equity");
  const [period, setPeriod] = useState<number | null>(null);
  const ensureMonthEnd = trpc.polymarket.ensureMonthEnd.useMutation({
    onSuccess: result => {
      if (result.ok && !("skipped" in result))
        void utils.polymarket.history.invalidate();
    },
  });
  const checkedMonthEnd = useRef(false);
  const sync = trpc.polymarket.snapshot.useMutation({
    onSuccess: () => utils.polymarket.history.invalidate(),
  });
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      sync.mutate();
    }
  }, []);
  const points = history.data ?? [];
  useEffect(() => {
    if (!history.isSuccess || checkedMonthEnd.current) return;
    const now = new Date();
    const cut = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    if (cut <= Date.UTC(2026, 3, 23)) return;
    checkedMonthEnd.current = true;
    if (!points.some(point => point.ts === cut - 1)) ensureMonthEnd.mutate();
  }, [history.isSuccess]);
  const latest = points.at(-1);
  const metrics = polymarketMetrics(points);
  const filledPoints = fillEquityGaps(points);
  const months = monthlyEquity(
    filledPoints,
    INITIAL_DEPOSIT,
    "2026-04",
    Date.now()
  );
  const chartPoints = filledPoints.map(point => ({
    ...point,
    value: curveValue(point.equity, mode),
  }));
  const selectedReturn =
    period !== null && mode === "return"
      ? periodReturn(points, Date.now() - period * 86400000)
      : null;
  const visiblePoints = selectedReturn
    ? selectedReturn.points
    : period === null
      ? chartPoints
      : chartPoints.filter(point => point.ts >= Date.now() - period * 86400000);
  const displayedValue =
    mode === "return" && period !== null
      ? selectedReturn?.points.length && selectedReturn.points.length > 1
        ? selectedReturn.points.at(-1)!.value
        : null
      : latest
        ? curveValue(latest.equity, mode)
        : null;
  const values = visiblePoints
    .map(point => point.value)
    .filter(Number.isFinite);
  const minValue = values.length ? Math.min(...values) : 0;
  const maxValue = values.length ? Math.max(...values) : 1;
  const padding = Math.max(
    (maxValue - minValue) * 0.04,
    mode === "return" ? 0.05 : 0.01
  );
  const domain: [number, number] = [minValue - padding, maxValue + padding];
  const zeroOffset =
    maxValue <= 0 ? 0 : minValue >= 0 ? 1 : maxValue / (maxValue - minValue);
  const dottedPoints = visiblePoints.flatMap((point, i) => {
    const prev = visiblePoints[i - 1];
    const crossing =
      mode === "return" && prev && prev.value * point.value < 0
        ? [
            {
              ts:
                prev.ts +
                ((point.ts - prev.ts) * Math.abs(prev.value)) /
                  (Math.abs(prev.value) + Math.abs(point.value)),
              value: 0,
              positive: 0,
              negative: 0,
            },
          ]
        : [];
    return [
      ...crossing,
      {
        ...point,
        positive: Math.max(point.value, 0),
        negative: Math.min(point.value, 0),
      },
    ];
  });
  const positionsPanel = (
      <div className="space-y-4 mt-8 border-t border-border pt-6 sm:mt-10 sm:pt-8">
        <div className="flex justify-between items-center gap-2"><h4 className="text-base font-light">当前持仓{positions.data ? `（${positions.data.length}）` : ""}</h4><button type="button" className="pill-tab" onClick={() => void positions.refetch()} disabled={positions.isFetching}>{positions.isFetching ? "更新中…" : "刷新持仓"}</button></div>
        {positions.error && <p role="alert" className="text-sm text-red-500">持仓读取失败：{positions.error.message}{positions.data ? "（显示上次成功的数据）" : ""}</p>}
        {positions.isLoading ? <p className="text-sm text-muted-foreground">正在读取持仓…</p> : positions.data?.length === 0 ? <p className="text-sm text-muted-foreground">暂无当前持仓</p> : positions.data && <>
          <div className="space-y-3 md:hidden">
            {positions.data.map(position => (
              <article key={position.id} className="rounded-lg bg-muted/40 p-4 text-sm space-y-4">
                <div><div className="font-medium break-words">{position.title}</div><div className="mt-1 text-muted-foreground"><span className="text-red-500">{position.outcome} {(position.avgPrice * 100).toFixed(1)}¢</span> · {money(position.size)} 份额</div></div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <div><dt className="text-xs text-muted-foreground">均价 → 当前价</dt><dd className="num-display mt-1">{(position.avgPrice * 100).toFixed(1)}¢ → {(position.currentPrice * 100).toFixed(1)}¢</dd></div>
                  <div><dt className="text-xs text-muted-foreground">交易金额</dt><dd className="num-display mt-1">${money(position.size * position.avgPrice)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">可赢利金额</dt><dd className="num-display mt-1">${money(position.size)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">价值</dt><dd className="num-display mt-1">${money(position.value)}<span className="block" style={{ color: position.pnl < 0 ? "#e24b4b" : "#26bd66" }}>{position.pnl >= 0 ? "+" : "−"}${money(Math.abs(position.pnl))}{position.size * position.avgPrice > 0 ? ` (${(position.pnl / (position.size * position.avgPrice) * 100).toFixed(2)}%)` : ""}</span></dd></div>
                </dl>
              </article>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto"><table className="w-full min-w-[700px] text-sm text-left border-separate border-spacing-y-2"><thead className="text-xs text-muted-foreground"><tr>{["盘口", "均价 → 当前价", "交易金额", "可赢利金额", "价值"].map(label => <th key={label} className="p-3 font-normal">{label}</th>)}</tr></thead><tbody>{positions.data.map(position => <tr key={position.id} className="bg-muted/40"><td className="p-3 rounded-l-lg"><div>{position.title}</div><div className="mt-1 text-muted-foreground"><span className="text-red-500">{position.outcome} {(position.avgPrice * 100).toFixed(1)}¢</span> · {money(position.size)} 份额</div></td><td className="p-3 num-display">{(position.avgPrice * 100).toFixed(1)}¢ → {(position.currentPrice * 100).toFixed(1)}¢</td><td className="p-3 num-display">${money(position.size * position.avgPrice)}</td><td className="p-3 num-display">${money(position.size)}</td><td className="p-3 rounded-r-lg num-display"><div>${money(position.value)}</div><div style={{ color: position.pnl < 0 ? "#e24b4b" : "#26bd66" }}>{position.pnl >= 0 ? "+" : "−"}${money(Math.abs(position.pnl))}{position.size * position.avgPrice > 0 ? ` (${(position.pnl / (position.size * position.avgPrice) * 100).toFixed(2)}%)` : ""}</div></td></tr>)}</tbody></table></div></>}
        <p className="text-xs text-muted-foreground">每 60 秒更新 · 不显示可赎回或价值低于 $0.01 的仓位 · 未实现盈亏不含入场手续费</p>
      </div>
  );
  return (
    <section className="glass-card p-5 sm:p-8 space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-xl font-light">Polymarket 账户净值</h3>
        </div>
        <div className="flex gap-2">
          <button
            className="pill-tab"
            onClick={() => sync.mutate()}
            disabled={sync.isPending}
          >
            {sync.isPending ? "更新中…" : "更新净值"}
          </button>
        </div>
      </div>
      {latest && (
        <div>
          <div
            className="num-display text-4xl"
            style={
              mode === "return" && displayedValue !== null
                ? { color: displayedValue < 0 ? "#e24b4b" : "#26bd66" }
                : undefined
            }
          >
            {displayedValue === null
              ? "数据不足"
              : showCurveValue(displayedValue, mode)}
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            {selectedReturn?.baseline
              ? `收益起点 ${date(selectedReturn.baseline.ts)} · `
              : "现金＋持仓估值 · "}
            {date(latest.ts)}（北京时间）
          </p>
        </div>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          ["年化收益率", metrics.annual === null ? "数据不足" : `${(metrics.annual * 100).toFixed(2)}%`],
          ["胜率", closed.data?.winRate == null ? "数据不足" : `${(closed.data.winRate * 100).toFixed(2)}%`],
          ["盈亏比", closed.data?.payoff == null ? "数据不足" : closed.data.payoff.toFixed(2)],
          ["夏普比率", metrics.sharpe == null ? "数据不足" : metrics.sharpe.toFixed(2)],
          ["最大回撤", metrics.maxDrawdown == null ? "数据不足" : `−${(metrics.maxDrawdown * 100).toFixed(2)}%`],
          ["索提诺比率", metrics.sortino == null ? "数据不足" : metrics.sortino.toFixed(2)],
          ["卡玛比率", metrics.calmar == null ? "数据不足" : metrics.calmar.toFixed(2)],
        ].map(([label, value]) => <div key={label} className="rounded-lg p-3 border bg-card"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-2 text-lg num-display">{value}</div></div>)}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3 text-sm text-muted-foreground">
        <span>{closed.data ? `已退出仓位 ${closed.data.count} 个` : "仓位数量暂不可用"}</span>
        <details className="sm:text-right">
          <summary className="cursor-pointer underline underline-offset-4">ⓘ 指标说明</summary>
          <ul className="mt-3 max-w-xl space-y-1 text-left text-sm leading-6 list-disc pl-5">
            <li>年化收益率：按首末净值和实际天数计算。</li>
            <li>卡玛比率：年化收益率除以已记录净值最大回撤。</li>
            <li>夏普比率：采用相邻 UTC 日收益，无风险利率为 0%，至少需要 30 个日收益样本。</li>
            <li>索提诺比率：目标日收益为 0%，下行偏差按全部有效日收益计算，按 365 天年化；至少需要 30 个样本和非零下行偏差。</li>
            <li>最大回撤：已记录净值从历史高点至后续低点的最大跌幅。</li>
            <li>胜率与盈亏比：按接口返回的已退出仓位的已实现盈亏计算；持平仓位不计入胜率，仍持有的仓位不计入。</li>
            <li>净值指标基于无额外充提；净值记录间断可能低估回撤。</li>
          </ul>
        </details>
      </div>
      {closed.error && <p role="alert" className="text-xs text-red-500">已结束仓位统计暂不可用：{closed.error.message}</p>}
      <div
        role="group"
        aria-label="曲线展示形式"
        className="flex flex-wrap gap-2"
      >
        {MODES.map(option => (
          <button
            key={option.id}
            type="button"
            aria-pressed={mode === option.id}
            className={`pill-tab ${mode === option.id ? "active" : ""}`}
            onClick={() => setMode(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {(sync.error || history.error) && (
        <p role="alert" className="text-sm text-red-500">
          {sync.error?.message ?? history.error?.message}
          {latest ? " 当前显示上次成功记录。" : ""}
        </p>
      )}
      {points.length > 0 ? (
        <>
          <div
            className="h-72 sm:h-80"
            role="img"
            aria-label={`Polymarket ${MODES.find(item => item.id === mode)?.label}历史曲线`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dottedPoints}
                margin={{ top: 15, right: 12, left: 8, bottom: 10 }}
              >
                <defs>
                  <linearGradient
                    id="polyReturnColor"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset={zeroOffset} stopColor="#26bd66" />
                    <stop offset={zeroOffset} stopColor="#e24b4b" />
                  </linearGradient>
                  <linearGradient
                    id="polyEquityGlow"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#26bd66" stopOpacity={0.27} />
                    <stop
                      offset="100%"
                      stopColor="#26bd66"
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                  <pattern
                    id="polyEquityDots"
                    width="8"
                    height="8"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle
                      cx="2"
                      cy="2"
                      r="0.9"
                      fill="#26bd66"
                      fillOpacity="0.65"
                    />
                  </pattern>
                  <pattern
                    id="polyLossDots"
                    width="8"
                    height="8"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle
                      cx="2"
                      cy="2"
                      r="0.9"
                      fill="#e24b4b"
                      fillOpacity="0.65"
                    />
                  </pattern>
                </defs>
                <XAxis
                  dataKey="ts"
                  type="number"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={value => date(value)}
                  minTickGap={60}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  domain={domain}
                  allowDataOverflow
                  tickFormatter={value => showCurveValue(value, mode)}
                  width={80}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  labelFormatter={value => date(Number(value))}
                  formatter={(value: number) => [
                    showCurveValue(value, mode),
                    MODES.find(item => item.id === mode)?.label ?? "账户净值",
                  ]}
                />
                <Area
                  type="linear"
                  dataKey="value"
                  stroke="none"
                  fill={
                    mode === "return"
                      ? "url(#polyReturnColor)"
                      : "url(#polyEquityGlow)"
                  }
                  fillOpacity={mode === "return" ? 0.14 : 1}
                  baseValue={mode === "return" ? 0 : "dataMin"}
                  isAnimationActive={false}
                  tooltipType="none"
                />
                <Area
                  type="linear"
                  dataKey="value"
                  stroke={
                    mode === "return" ? "url(#polyReturnColor)" : "#26bd66"
                  }
                  strokeWidth={3}
                  fill={mode === "return" ? "none" : "url(#polyEquityDots)"}
                  baseValue={mode === "return" ? 0 : "dataMin"}
                  dot={visiblePoints.length < 2}
                  activeDot={{ r: 5, strokeWidth: 2, fill: "#26bd66" }}
                  style={{
                    filter: "drop-shadow(0 0 8px rgba(38,189,102,.35))",
                  }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                {mode === "return" && (
                  <Area
                    type="linear"
                    dataKey="positive"
                    stroke="none"
                    fill="url(#polyEquityDots)"
                    baseValue={0}
                    isAnimationActive={false}
                    tooltipType="none"
                  />
                )}
                {mode === "return" && (
                  <Area
                    type="linear"
                    dataKey="negative"
                    stroke="none"
                    fill="url(#polyLossDots)"
                    baseValue={0}
                    isAnimationActive={false}
                    tooltipType="none"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div
            role="group"
            aria-label="曲线时间范围"
            className="flex flex-wrap gap-2"
          >
            {[
              { label: "1日", days: 1 },
              { label: "1周", days: 7 },
              { label: "1月", days: 30 },
              { label: "半年", days: 180 },
              { label: "1年", days: 365 },
              { label: "全部", days: null },
            ].map(item => (
              <button
                key={item.label}
                type="button"
                className={`pill-tab ${period === item.days ? "active" : ""}`}
                aria-pressed={period === item.days}
                onClick={() => setPeriod(item.days)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {visiblePoints.length === 0 && (
            <p className="text-center text-sm text-muted-foreground">
              该时间范围暂无净值记录
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            从 {date(points[0].ts)} 开始记录。
            {points.length === 1
              ? "已记录首个净值点，后续采集后形成曲线。"
              : ""}
            现金按稳定币面值计，充提会改变曲线。
          </p>
          {positionsPanel}
          <div className="mt-8 border-t border-border pt-6 sm:mt-10 sm:pt-8 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h4 className="text-base font-light">每月收益</h4>
              <span className="text-xs text-muted-foreground">
                按 UTC 月末净值计算 · 本月截至最新净值
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {months.map(row => (
                <div
                  key={row.month}
                  className="rounded-lg px-4 py-3"
                  style={{
                    background: "var(--surface-subtle)",
                    border: "1px solid var(--panel-border)",
                  }}
                >
                  <div className="text-xs text-muted-foreground">
                    {row.month}
                    {row.current ? "（本月）" : ""}
                  </div>
                  <div className="num-display mt-2 text-xl">
                    {row.percent === null
                      ? "数据不足"
                      : `${row.percent > 0 ? "+" : ""}${row.percent.toFixed(2)}%`}
                  </div>
                  {mode === "equity" && row.profit !== null && (
                    <div className="text-xs text-muted-foreground mt-1">
                      {row.profit > 0 ? "+" : ""}
                      {money(row.profit)} USD
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <><p className="py-16 text-center text-sm text-muted-foreground">
          {sync.isPending || history.isLoading
            ? "正在读取现金和持仓估值…"
            : "尚无成功采集的净值记录。"}
        </p>{positionsPanel}</>
      )}
    </section>
  );
}
