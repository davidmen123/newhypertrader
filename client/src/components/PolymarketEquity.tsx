import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { fillEquityGaps } from "@/lib/fillEquityGaps";
import { monthlyEquity } from "@/lib/monthlyEquity";
import {
  Line,
  LineChart,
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
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<CurveMode>("equity");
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
  return (
    <section className="glass-card p-5 sm:p-8 space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-xl font-light">Polymarket 账户净值</h3>
          <a
            className="text-xs text-muted-foreground"
            href="https://polymarket.com/@bootcamptrader"
            target="_blank"
            rel="noreferrer"
          >
            BootcampTrader ↗
          </a>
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
          <div className="num-display text-4xl">
            {showCurveValue(curveValue(latest.equity, mode), mode)}
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            现金＋持仓估值 · {date(latest.ts)}（北京时间）
          </p>
        </div>
      )}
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
              <LineChart
                data={chartPoints}
                margin={{ top: 15, right: 12, left: 8, bottom: 10 }}
              >
                <XAxis
                  dataKey="ts"
                  type="number"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={value => date(value)}
                  minTickGap={60}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  domain={["auto", "auto"]}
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
                <Line
                  type="linear"
                  dataKey="value"
                  stroke="rgb(215 187 114)"
                  strokeWidth={2}
                  dot={points.length < 3}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-muted-foreground">
            从 {date(points[0].ts)} 开始记录。
            {points.length === 1
              ? "已记录首个净值点，后续采集后形成曲线。"
              : ""}
            现金按稳定币面值计，充提会改变曲线。
          </p>
          <div className="pt-3 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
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
                  {row.profit !== null && (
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
        <p className="py-16 text-center text-sm text-muted-foreground">
          {sync.isPending || history.isLoading
            ? "正在读取现金和持仓估值…"
            : "尚无成功采集的净值记录。"}
        </p>
      )}
    </section>
  );
}
