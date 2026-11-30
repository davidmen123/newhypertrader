import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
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

export default function PolymarketEquity() {
  const history = trpc.polymarket.history.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  const utils = trpc.useUtils();
  const backfill = trpc.polymarket.backfill.useMutation();
  const [progress, setProgress] = useState("");
  const [filling, setFilling] = useState(false);
  const cancel = useRef(false);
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
  const latest = points.at(-1);
  const chartPoints: Array<{ ts: number; equity: number | null }> = [];
  for (const point of points) {
    const previous = chartPoints.at(-1);
    if (previous && point.ts - previous.ts > 36 * 3600000)
      chartPoints.push({ ts: previous.ts + 1, equity: null });
    chartPoints.push(point);
  }
  async function fillHistory() {
    setFilling(true);
    cancel.current = false;
    const present = new Set(
      points.filter(p => (p.ts + 1) % 86400000 === 0).map(p => new Date(p.ts + 1).toISOString().slice(0, 10))
    );
    const start = Date.parse("2026-04-23T00:00:00Z");
    const today = new Date().toISOString().slice(0, 10);
    let failures = 0,
      completed = 0;
    for (
      let t = start;
      new Date(t).toISOString().slice(0, 10) < today && !cancel.current;
      t += 86400000
    ) {
      const day = new Date(t).toISOString().slice(0, 10);
      const cut = new Date(t + 86400000).toISOString().slice(0, 10);
      if (present.has(cut)) continue;
      setProgress(
        `正在补录 ${day} · 已完成 ${completed} 天 · 未能核验 ${failures} 天`
      );
      try {
        await backfill.mutateAsync({ date: day });
        completed++;
        await utils.polymarket.history.invalidate();
      } catch {
        failures++;
      }
      if (!cancel.current)
        await new Promise(resolve => setTimeout(resolve, 32000));
    }
    setProgress(
      `补录${cancel.current ? "已暂停" : "已结束"}：新增 ${completed} 天，未能核验 ${failures} 天。`
    );
    setFilling(false);
  }
  useEffect(
    () => () => {
      cancel.current = true;
    },
    []
  );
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
            onClick={() => (filling ? (cancel.current = true) : fillHistory())}
          >
            {filling ? "暂停补录" : "补录历史"}
          </button>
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
            {money(latest.equity)}{" "}
            <span className="text-base text-muted-foreground">USD</span>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            现金＋持仓估值 · {date(latest.ts)}（北京时间）
          </p>
        </div>
      )}
      {(sync.error || history.error) && (
        <p role="alert" className="text-sm text-red-500">
          {sync.error?.message ?? history.error?.message}
          {latest ? " 当前显示上次成功记录。" : ""}
        </p>
      )}
      {progress && (
        <p className="text-xs text-muted-foreground">
          {progress} 保持页面打开以继续补录。
        </p>
      )}
      {points.length > 0 ? (
        <>
          <div
            className="h-72 sm:h-80"
            role="img"
            aria-label="Polymarket 账户净值历史曲线"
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
                  tickFormatter={money}
                  width={80}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  labelFormatter={value => date(Number(value))}
                  formatter={(value: number) => [
                    money(value) + " USD",
                    "账户净值",
                  ]}
                />
                <Line
                  type="linear"
                  dataKey="equity"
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
            曲线缺口表示没有可核验的记录。现金按稳定币面值计，充提会改变曲线。
          </p>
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
