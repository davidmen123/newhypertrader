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
const LOCAL_ERRORS_KEY = "polymarket-backfill-connection-errors-v1";

export default function PolymarketEquity() {
  const history = trpc.polymarket.history.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  const utils = trpc.useUtils();
  const backfill = trpc.polymarket.backfill.useMutation();
  const errors = trpc.polymarket.backfillErrors.useQuery();
  const [progress, setProgress] = useState("");
  const [filling, setFilling] = useState(false);
  const [connectionErrors, setConnectionErrors] = useState<
    Record<string, string>
  >(() => {
    try {
      const v = JSON.parse(localStorage.getItem(LOCAL_ERRORS_KEY) ?? "{}");
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch {
      return {};
    }
  });
  function recordConnectionError(day: string, reason?: string) {
    setConnectionErrors(previous => {
      const next = { ...previous };
      if (reason) next[day] = reason;
      else delete next[day];
      try {
        localStorage.setItem(LOCAL_ERRORS_KEY, JSON.stringify(next));
      } catch {
        /* Display in this session if storage is unavailable. */
      }
      return next;
    });
  }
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
  const chartPoints: Array<{
    ts: number;
    equity: number | null;
    verified: number | null;
    estimated: boolean;
  }> = [];
  for (const point of points) {
    const previous = chartPoints.at(-1);
    if (previous && point.ts - previous.ts > 36 * 3600000)
      chartPoints.push({
        ts: previous.ts + 1,
        equity: null,
        verified: null,
        estimated: false,
      });
    chartPoints.push({
      ...point,
      verified: point.estimated ? null : point.equity,
    });
  }
  async function fillHistory() {
    setFilling(true);
    cancel.current = false;
    const present = new Set(
      points
        .filter(p => (p.ts + 1) % 86400000 === 0)
        .map(p => new Date(p.ts + 1).toISOString().slice(0, 10))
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
        const result = await backfill.mutateAsync({
          date: day,
          allowEstimate: true,
        });
        recordConnectionError(day);
        if (result.ok) completed++;
        else failures++;
      } catch (error) {
        failures++;
        recordConnectionError(day, "请求未完成或服务器无法记录错误，请重试");
        setProgress(
          `补录 ${day} 时请求失败：${error instanceof Error ? error.message : "网络错误"}。可重新点击补录历史重试。`
        );
      }
      // A chart refresh failure is not a failed backfill or an extra attempt.
      void utils.polymarket.history.invalidate();
      void utils.polymarket.backfillErrors.invalidate();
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
      {errors.error && (
        <p role="alert" className="text-sm text-red-500">
          无法读取失败记录：{errors.error.message}
        </p>
      )}
      {!!Object.keys(connectionErrors).length && (
        <details className="text-xs text-muted-foreground">
          <summary>
            本设备记录的请求失败（{Object.keys(connectionErrors).length} 天）
          </summary>
          <ul className="mt-2 space-y-1">
            {Object.entries(connectionErrors).map(([day, reason]) => (
              <li key={day}>
                {day}：{reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      {!!errors.data?.length && (
        <details className="text-xs text-muted-foreground">
          <summary>尚未核验的日期（{errors.data.length} 天）</summary>
          <ul className="mt-2 space-y-1">
            {errors.data.map(row => (
              <li key={row.day}>
                {row.day}：{row.reason}（尝试 {row.attempts} 次）
              </li>
            ))}
          </ul>
        </details>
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
                  formatter={(value: number, _name, item) => [
                    money(value) + " USD",
                    item.payload?.estimated
                      ? "估算净值（部分持仓按成本）"
                      : "账户净值",
                  ]}
                />
                <Line
                  type="linear"
                  dataKey="equity"
                  stroke="rgb(215 187 114)"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={(props: any) =>
                    props.payload?.estimated ? (
                      <circle
                        key={props.key}
                        cx={props.cx}
                        cy={props.cy}
                        r={3}
                        fill="rgb(215 187 114)"
                      />
                    ) : (
                      <circle
                        key={props.key}
                        cx={props.cx}
                        cy={props.cy}
                        r={points.length < 3 ? 3 : 0}
                      />
                    )
                  }
                  connectNulls={false}
                  isAnimationActive={false}
                />
                <Line
                  type="linear"
                  dataKey="verified"
                  name="已核验"
                  stroke="rgb(215 187 114)"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                  legendType="none"
                  tooltipType="none"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-muted-foreground">
            从 {date(points[0].ts)} 开始记录。
            {points.length === 1
              ? "已记录首个净值点，后续采集后形成曲线。"
              : ""}
            圆点及虚线附近包含估算：部分持仓缺少当时价格，按成本估值，可能有偏差。曲线缺口表示数据仍不可用。现金按稳定币面值计，充提会改变曲线。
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
