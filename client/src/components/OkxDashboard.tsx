import { type ReactNode, useState } from "react";
import { okxCollectedMetrics, summarizeOkxBills } from "@shared/okxAnalytics";
import { trpc } from "@/lib/trpc";
import { MetricTile } from "./AccountOverview";
import { TreemapContent } from "./PnlBySymbol";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
} from "recharts";

const PROFIT = "oklch(68% 0.15 145)";
const LOSS = "oklch(62% 0.15 25)";
const DAY = 86400000;
const tooltipStyle = {
  background: "var(--background)",
  border: "1px solid var(--panel-border)",
  borderRadius: 8,
  fontSize: 12,
};
const axisStyle = { fill: "var(--text-soft)", fontSize: 10 };
const date = (time: number) =>
  new Date(time + 8 * 3600000).toISOString().slice(0, 10);
const fmt = (value: unknown) =>
  value == null || value === "" || !Number.isFinite(Number(value))
    ? "—"
    : Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
function Panel({
  title,
  note,
  actions,
  children,
}: {
  title: string;
  note?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="glass-card px-4 py-5 sm:px-8 sm:py-7 fade-in">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            className="text-xl font-light sm:text-2xl"
            style={{ fontFamily: "Cormorant Garamond, serif" }}
          >
            {title}
          </h2>
          <div
            className="mt-2"
            style={{
              width: 40,
              height: 1,
              background: "rgb(215 187 114 / 62%)",
            }}
          />
          {note && (
            <p className="mt-2 text-xs text-muted-foreground/60 max-w-3xl leading-relaxed">
              {note}
            </p>
          )}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="py-12 text-center text-sm text-muted-foreground/60">
      {children}
    </div>
  );
}
function Table({
  rows,
  columns,
}: {
  rows: Record<string, unknown>[];
  columns: [string, string][];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="text-muted-foreground/60">
            {columns.map(([key, label]) => (
              <th
                className="px-3 py-3 font-normal tracking-wide whitespace-nowrap"
                key={key}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-border/30 hover:bg-muted/20">
              {columns.map(([key]) => (
                <td
                  className="px-3 py-3 num-display whitespace-nowrap"
                  key={key}
                >
                  {String(row[key] ?? "—") || "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <Empty>暂无记录</Empty>}
    </div>
  );
}
export default function OkxDashboard() {
  const status = trpc.okx.status.useQuery();
  const overview = trpc.okx.overview.useQuery(undefined, {
    enabled: status.data?.configured === true,
    staleTime: 30000,
    retry: false,
  });
  const history = trpc.okx.history.useQuery(undefined, {
    enabled: status.data?.configured === true,
    retry: false,
  });
  const snapshot = trpc.okx.snapshot.useMutation();
  const sync = trpc.okx.syncBills.useMutation();
  const sourceSync = trpc.okx.syncSource.useMutation();
  const archive = trpc.okx.archive.useMutation();
  const [archivePeriod, setArchivePeriod] = useState("2021-Q1");
  const [archiveResult, setArchiveResult] = useState<{state: string; url: string | null} | null>(null);
  const importer = trpc.okx.importBills.useMutation();
  const [selectedCurrency, setCurrency] = useState("USDT");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const records = history.data ?? [];
  const equity = records
    .filter(r => r.kind === "equity")
    .map(r => ({ time: Number(r.ts), equity: Number(r.payload.totalBal) }));
  const bills = records.filter(r => r.kind === "bill").map(r => r.payload);
  const currencies = Array.from(
    new Set(
      records
        .map(r => r.payload.ccy)
        .filter(
          (ccy): ccy is string => typeof ccy === "string" && ccy.length > 0
        )
    )
  ).sort();
  const currency = currencies.includes(selectedCurrency)
    ? selectedCurrency
    : (currencies[0] ?? "USDT");
  const [range, setRange] = useState("MAX");
  const [customStart, setCustomStart] = useState(date(Date.now() - 29 * DAY));
  const [customEnd, setCustomEnd] = useState(date(Date.now()));
  const [chartMode, setChartMode] = useState("equity");
  const start =
    range === "CUSTOM"
      ? new Date(`${customStart}T00:00:00+08:00`).getTime()
      : range === "MAX"
        ? -Infinity
        : Date.now() - Number(range.replace("D", "")) * DAY;
  const end =
    range === "CUSTOM"
      ? new Date(`${customEnd}T23:59:59.999+08:00`).getTime()
      : Infinity;
  const selectedBills = bills.filter(
    row => Number(row.ts) >= start && Number(row.ts) <= end
  );
  const metrics = okxCollectedMetrics(records, currency);
  const coverage = records.filter(r => r.kind === "coverage");
  const summary = summarizeOkxBills(selectedBills, currency);
  const selectedEquity = equity.filter(
    row => row.time >= start && row.time <= end
  );
  const symbolRows = summary.symbols
    .filter(row => Math.abs(row.pnl) > 0.000001)
    .map(row => ({
      symbol: row.symbol,
      name: row.symbol,
      netPnl: row.pnl,
      size: Math.abs(row.pnl),
    }));
  const rangeControls = (
    <div className="flex flex-wrap items-center gap-2">
      {["7D", "30D", "90D", "MAX", "CUSTOM"].map(item => (
        <button
          type="button"
          key={item}
          className={`pill-tab ${range === item ? "active" : ""}`}
          onClick={() => setRange(item)}
        >
          {item === "CUSTOM" ? "自定义" : item}
        </button>
      ))}
      {range === "CUSTOM" && (
        <>
          <input
            aria-label="开始日期"
            type="date"
            value={customStart}
            max={customEnd}
            onChange={e => setCustomStart(e.target.value)}
            className="h-8 rounded border border-input bg-transparent px-2 text-xs"
          />
          <input
            aria-label="结束日期"
            type="date"
            value={customEnd}
            min={customStart}
            onChange={e => setCustomEnd(e.target.value)}
            className="h-8 rounded border border-input bg-transparent px-2 text-xs"
          />
        </>
      )}
    </div>
  );
  const currencyControl = (
    <select
      aria-label="账单结算币种"
      value={currency}
      onChange={e => setCurrency(e.target.value)}
      className="bg-background border border-input rounded-md px-3 py-1 text-xs"
    >
      {(currencies.length ? currencies : ["USDT"]).map(ccy => (
        <option key={ccy}>{ccy}</option>
      ))}
    </select>
  );
  const data = overview.data;
  async function refresh() {
    setBusy(true);
    setMessage("正在保存净值并回补账单…");
    try {
      const failures: string[] = [];
      try {
        await snapshot.mutateAsync();
      } catch {
        failures.push("净值采集失败");
      }
      let after: string | undefined;
      let count = 0;
      try {
        do {
          const result = await sync.mutateAsync({ after });
          count += result.count;
          after = result.next ?? undefined;
          setMessage(`已同步 ${count} 条账单…`);
          if (after) await new Promise(resolve => setTimeout(resolve, 500));
        } while (after);
      } catch (error) {
        failures.push(
          `交易账单：${error instanceof Error ? error.message : "读取失败"}`
        );
      }
      for (const source of [
        "deposits",
        "withdrawals",
        "positions",
        "funding",
        "SPOT",
        "MARGIN",
        "SWAP",
        "FUTURES",
        "OPTION",
      ] as const) {
        try {
          let cursor: string | undefined;
          do {
            setMessage(`正在同步 ${source}…`);
            const page = await sourceSync.mutateAsync({
              source,
              after: cursor,
            });
            cursor = page.next ?? undefined;
            if (cursor) await new Promise(resolve => setTimeout(resolve, 1100));
          } while (cursor);
        } catch (error) {
          failures.push(
            `${source}: ${error instanceof Error ? error.message : "读取失败"}`
          );
        }
      }
      await Promise.all([history.refetch(), overview.refetch()]);
      if (failures.length) {
        setMessage(`部分数据已保存；${failures.join("；")}`);
        return;
      }
      setMessage(
        `已同步 ${count} 条账单。API 可用窗口之前的历史仍需补充归档账单。`
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "同步失败");
    } finally {
      setBusy(false);
    }
  }
  if (status.isLoading)
    return (
      <Panel title="账户概览">
        <Empty>正在检查欧易连接…</Empty>
      </Panel>
    );
  if (status.error)
    return (
      <Panel title="账户概览">
        <Empty>{status.error.message}</Empty>
      </Panel>
    );
  if (!status.data?.configured)
    return (
      <Panel title="账户概览">
        <Empty>欧易账户待连接：尚未配置只读 API。</Empty>
      </Panel>
    );
  const unavailable = history.isLoading ? "读取中" : "待完整账户核算";
  const historyEmpty = history.error
    ? "历史数据读取失败，请重试同步"
    : history.isLoading
      ? "正在读取历史数据…"
      : "该区间暂无已同步数据";
  return (
    <div className="space-y-5">
      <Panel
        title="已采集数据统计"
        note="按所选原币统计；充提只计成功记录，统计范围为已获取记录，不代表开户以来完整历史。已平仓指标仅含历史持仓中的完整平仓/清算，未混入现货成交。"
        actions={currencyControl}
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricTile
            label={`累计入金 ${currency}`}
            value={
              coverage.some(r => r.payload.source === "deposits")
                ? fmt(metrics.deposits)
                : "待同步"
            }
          />
          <MetricTile
            label={`累计出金 ${currency}`}
            value={
              coverage.some(r => r.payload.source === "withdrawals")
                ? fmt(metrics.withdrawals)
                : "待同步"
            }
          />
          <MetricTile
            label={`净入金 ${currency}`}
            value={
              coverage.some(r => r.payload.source === "deposits") &&
              coverage.some(r => r.payload.source === "withdrawals")
                ? fmt(metrics.netDeposits)
                : "待同步"
            }
          />
          <MetricTile
            label={`已平仓净盈亏 ${currency}`}
            value={fmt(metrics.realizedPnl)}
            sub={`${metrics.closedCount} 个完整平仓记录`}
          />
          <MetricTile
            label="已平仓胜率"
            value={
              metrics.winRate == null
                ? "无可计算样本"
                : `${fmt(metrics.winRate)}%`
            }
          />
          <MetricTile
            label="平均盈利 / 平均亏损"
            value={fmt(metrics.payoffRatio)}
          />
          <MetricTile
            label="盈利因子"
            value={fmt(metrics.profitFactor)}
            sub="无亏损样本时不显示比值"
          />
        </div>
        <div className="mt-4 text-xs text-muted-foreground space-y-1">
          {coverage.map(r => (
            <p key={String(r.payload.source)}>
              {String(r.payload.source)} ·{" "}
              {r.payload.state === "window_complete"
                ? "API 可用窗口已同步"
                : r.payload.state === "error"
                  ? `读取失败：${String(r.payload.message)}`
                  : "历史分页未完成"}
            </p>
          ))}
        </div>
      </Panel>
      <Panel
        title="账户概览"
        note="欧易 · 交易、资金及赚币账户统一估值，单位 USD"
        actions={
          <button className="pill-tab" disabled={busy} onClick={refresh}>
            {busy ? "同步中…" : "同步数据"}
          </button>
        }
      >
        <div
          className="mb-4 flex flex-wrap gap-x-5 gap-y-2 rounded-lg px-4 py-3 text-xs text-muted-foreground"
          style={{
            background: "var(--surface-subtle)",
            border: "1px solid var(--panel-border)",
          }}
        >
          <span>数据来源 · OKX 只读</span>
          <span>历史范围 · 待补齐</span>
          <span>风险评级 · 数据不足</span>
          <span className="sm:ml-auto">
            {data
              ? `更新于 ${new Date(Number(data.valuation.ts)).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}`
              : "等待资产数据"}
          </span>
        </div>
        {overview.error && (
          <p role="alert" className="text-sm text-destructive mb-4">
            {overview.error.message}
          </p>
        )}
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(220px,0.75fr)_minmax(260px,0.85fr)]">
          <div
            className="rounded-lg px-5 py-5 sm:px-6 sm:py-6"
            style={{
              background:
                "linear-gradient(135deg, var(--surface-soft), var(--surface-subtle))",
              border: "1px solid var(--panel-border)",
            }}
          >
            <div className="text-muted-foreground tracking-widest text-[0.62rem]">
              总净值 (USD)
            </div>
            <div
              className="num-display mt-3"
              style={{ fontSize: "clamp(2rem, 5vw, 3.5rem)", lineHeight: 1 }}
            >
              {overview.isLoading ? "读取中…" : fmt(data?.valuation.totalBal)}
              <span className="ml-2 text-sm text-muted-foreground/55">USD</span>
            </div>
            <p className="mt-4 text-xs text-muted-foreground/60">
              净入金 · 数据不足
            </p>
          </div>
          <div className="grid gap-3">
            <MetricTile
              label="总盈亏"
              value={unavailable}
              valueFont="text"
              sub="待补全成本和外部资金流"
            />
            <MetricTile
              label="交易账户资产"
              value={fmt(data?.valuation.details.trading)}
              unit="USD"
              sub="包含现货、杠杆及合约"
            />
          </div>
          <div className="grid gap-3">
            <MetricTile
              label="资金账户资产"
              value={fmt(data?.valuation.details.funding)}
              unit="USD"
            />
            <MetricTile
              label="赚币账户资产"
              value={fmt(data?.valuation.details.earn)}
              unit="USD"
            />
          </div>
        </div>
        <div className="mt-5 mb-2 text-[0.62rem] tracking-widest text-muted-foreground">
          风险收益指标
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {["收益率", "最大回撤", "夏普比率", "胜率", "盈亏比"].map(label => (
            <MetricTile
              key={label}
              label={label}
              value={
                label === "胜率"
                  ? metrics.winRate == null
                    ? "待完整平仓样本"
                    : `${fmt(metrics.winRate)}%`
                  : label === "盈亏比"
                    ? fmt(metrics.payoffRatio)
                    : unavailable
              }
              valueFont="text"
              sub={
                label === "胜率" || label === "盈亏比"
                  ? `${currency} 完整平仓记录`
                  : "待完整历史核算"
              }
            />
          ))}
        </div>
        <details className="mt-5 text-xs text-muted-foreground">
          <summary className="cursor-pointer">数据覆盖范围与历史导入</summary>
          <p className="mt-3 leading-relaxed">
            仅包含当前凭据对应账户，不自动汇总其他子账户。MAX
            表示已保存的全部数据，不代表开户以来完整历史；账单盈亏不含未实现盈亏变化和完整现货成本核算。
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <select className="bg-background border rounded px-2 py-1" aria-label="历史归档季度" value={archivePeriod} onChange={e => { setArchivePeriod(e.target.value); setArchiveResult(null); }}>
              {Array.from({length: (new Date().getUTCFullYear()-2021)*4 + Math.floor(new Date().getUTCMonth()/3)}, (_,i) => `${2021+Math.floor(i/4)}-Q${i%4+1}`).map(period => <option key={period}>{period}</option>)}
            </select>
            {[true,false].map(apply => <button key={String(apply)} disabled={archive.isPending} className="pill-tab" onClick={async () => {
              const [year, quarter] = archivePeriod.split("-");
              try { setArchiveResult(await archive.mutateAsync({year:Number(year), quarter: quarter as "Q1"|"Q2"|"Q3"|"Q4", apply})); } catch(error) {setMessage(error instanceof Error ? error.message : "归档请求失败");}
            }}>{apply ? "申请季度归档" : "检查归档结果"}</button>)}
          </div>
          <p className="mt-2">早期交易账单可按季度申请（官方归档最早从 2021 年 2 月起）；每次申请受欧易限额约束。此归档仅含交易账户账单，不等于完整账户历史净值。</p>
          {archiveResult && <p className="mt-2">归档状态：{archiveResult.state} {archiveResult.url && <a className="underline" href={archiveResult.url} target="_blank" rel="noreferrer">下载官方归档</a>}</p>}
          <label className="pill-tab cursor-pointer mt-3 inline-block">
            导入归档账单 JSON
            <input
              aria-label="导入欧易原始账单 JSON"
              type="file"
              accept=".json"
              className="hidden"
              disabled={busy || importer.isPending}
              onChange={async e => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const rows = JSON.parse(await file.text());
                  const result = await importer.mutateAsync(rows);
                  await history.refetch();
                  setMessage(`已导入 ${result.count} 条账单`);
                } catch (error) {
                  setMessage(
                    error instanceof Error ? error.message : "导入失败"
                  );
                }
                e.target.value = "";
              }}
            />
          </label>
        </details>
        {message && (
          <p role="status" className="mt-3 text-xs text-muted-foreground">
            {message}
          </p>
        )}
        {history.error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {history.error.message}
          </p>
        )}
      </Panel>
      <Panel
        title="资金流水"
        note="已同步的成功充提，按原币统计；不包含主子账户划转，非完整账户净资金流"
      >
        <div className="grid grid-cols-3 gap-3">
          {["累计入金", "累计出金", "净入金"].map(label => (
            <MetricTile
              key={label}
              label={label}
              value={
                coverage.some(r => r.payload.source === "deposits") &&
                coverage.some(r => r.payload.source === "withdrawals")
                  ? fmt(
                      label === "累计入金"
                        ? metrics.deposits
                        : label === "累计出金"
                          ? metrics.withdrawals
                          : metrics.netDeposits
                    )
                  : "待同步充提记录"
              }
              unit={currency}
              valueFont="text"
            />
          ))}
        </div>
      </Panel>
      <Panel title="账户评级" note="五维账户体检">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {["盈利能力", "稳定性", "风险控制", "胜率", "市场感知"].map(label => (
            <MetricTile
              key={label}
              label={label}
              value={
                label === "胜率" && metrics.winRate != null
                  ? `${fmt(metrics.winRate)}%`
                  : "待收益核算"
              }
              valueFont="text"
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground/60">
          完整交易与资金流尚未核对，不生成评分。
        </p>
      </Panel>
      <Panel
        title="账户盈亏"
        note="图表与下方每日盈亏、盈亏图谱共用周期筛选"
        actions={rangeControls}
      >
        <div className="flex flex-wrap gap-2 mb-4">
          {[
            ["equity", "账户净值"],
            ["pnl", "账户总盈亏"],
          ].map(([key, label]) => (
            <button
              key={key}
              className={`pill-tab ${chartMode === key ? "active" : ""}`}
              onClick={() => setChartMode(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {chartMode === "pnl" ? (
          <Empty>数据不足 · 补齐历史成本及充提记录后显示账户总盈亏</Empty>
        ) : (
          <>
            <p className="mb-4 text-xs text-muted-foreground/60">
              USD
              资产快照，包含充提造成的变化，不等于交易收益。首次接入前的净值未还原。
            </p>
            {!selectedEquity.length ? (
              <Empty>{historyEmpty}</Empty>
            ) : (
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart
                  data={selectedEquity}
                  margin={{ top: 8, right: 8, left: 4, bottom: 8 }}
                >
                  <defs>
                    <linearGradient
                      id="okxEquityFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={PROFIT} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={PROFIT} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="rgb(117 160 148 / 14%)"
                    vertical={false}
                    strokeDasharray="2 8"
                  />
                  <XAxis
                    dataKey="time"
                    tickFormatter={t => date(t).slice(5)}
                    tick={axisStyle}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={axisStyle}
                    tickLine={false}
                    axisLine={false}
                    domain={["auto", "auto"]}
                    width={65}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={t =>
                      new Date(Number(t)).toLocaleString("zh-CN", {
                        timeZone: "Asia/Shanghai",
                      })
                    }
                  />
                  <Area
                    type="linear"
                    dataKey="equity"
                    name="净值 USD"
                    stroke={PROFIT}
                    fill="url(#okxEquityFill)"
                    dot={selectedEquity.length === 1}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </>
        )}
      </Panel>
      <Panel
        title="每日盈亏"
        note={`已同步账单盈亏及费用 · ${currency} · 不等同于每日账户总盈亏`}
        actions={currencyControl}
      >
        {!summary.daily.length ? (
          <Empty>{historyEmpty}</Empty>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {[
              ["pnl", "每日账单盈亏"],
              ["cumulative", "区间累计账单盈亏"],
            ].map(([key, label]) => (
              <div key={key} className="min-w-0">
                <p className="mb-2 text-xs text-muted-foreground/70">
                  {label} ({currency})
                </p>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart
                    data={summary.daily}
                    margin={{ top: 8, right: 8, left: 4, bottom: 8 }}
                  >
                    <CartesianGrid
                      stroke="rgb(117 160 148 / 14%)"
                      vertical={false}
                      strokeDasharray="2 8"
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={day => day.slice(5)}
                      tick={axisStyle}
                      tickLine={false}
                      axisLine={{ stroke: "var(--panel-border)" }}
                      minTickGap={28}
                    />
                    <YAxis
                      tick={axisStyle}
                      tickLine={false}
                      axisLine={false}
                      width={60}
                    />
                    <ReferenceLine
                      y={0}
                      stroke="var(--text-soft)"
                      strokeOpacity={0.45}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      cursor={{ fill: "var(--surface-subtle)" }}
                    />
                    <Bar
                      dataKey={key}
                      name={`${label} ${currency}`}
                      radius={[2, 2, 0, 0]}
                    >
                      {summary.daily.map(point => (
                        <Cell
                          key={point.date}
                          fill={
                            (key === "pnl" ? point.pnl : point.cumulative) >= 0
                              ? PROFIT
                              : LOSS
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Panel
        title="盈亏图谱"
        note={`按已同步账单盈亏及费用贡献显示 · ${currency} · 面积为绝对值，颜色区分盈亏`}
      >
        {!symbolRows.length ? (
          <Empty>
            {history.error || history.isLoading
              ? historyEmpty
              : "该区间暂无非零账单盈亏贡献"}
          </Empty>
        ) : (
          <div className="h-[360px] sm:h-[430px]">
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={symbolRows}
                dataKey="size"
                aspectRatio={1.8}
                stroke="var(--background)"
                content={<TreemapContent rows={symbolRows} unit={currency} />}
              >
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(_value, _name, item) => [
                    fmt(item.payload.netPnl),
                    `${item.payload.symbol} (${currency})`,
                  ]}
                />
              </Treemap>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
      <Panel
        title="当前持仓"
        note="数量保留欧易单位；衍生品为张，盈亏以结算币计价"
      >
        {overview.isLoading || overview.error ? (
          <Empty>{overview.error ? "持仓读取失败" : "正在读取持仓…"}</Empty>
        ) : (
          <Table
            rows={data?.positions ?? []}
            columns={[
              ["instId", "品种"],
              ["posSide", "方向"],
              ["pos", "数量"],
              ["avgPx", "均价"],
              ["upl", "浮盈亏"],
              ["ccy", "结算币"],
              ["lever", "杠杆"],
            ]}
          />
        )}
      </Panel>
      <Panel
        title="成交明细"
        note="来自欧易各产品成交接口；数量为交易所原始单位，费用按 feeCcy 原币保留。"
      >
        <Table
          rows={records
            .filter(
              r =>
                r.kind.startsWith("fills:") &&
                Number(r.payload.fillTime || r.payload.ts) >= start &&
                Number(r.payload.fillTime || r.payload.ts) <= end
            )
            .slice(-200)
            .reverse()
            .map(r => ({
              ...r.payload,
              time: new Date(
                Number(r.payload.fillTime || r.payload.ts)
              ).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }),
            }))}
          columns={[
            ["time", "成交时间"],
            ["instId", "品种"],
            ["side", "方向"],
            ["fillSz", "数量"],
            ["fillPx", "成交价"],
            ["fillPnl", "平仓盈亏"],
            ["fee", "费用/返佣"],
            ["feeCcy", "费用币种"],
          ]}
        />
      </Panel>
      <Panel
        title="交易记录"
        note="当前展示原始账单，含成交、费用和资金变动，尚未合并为完整开平仓交易"
      >
        <p className="text-xs text-muted-foreground/60 mb-3">
          当前周期 {selectedBills.length} 条 · 显示最近 200 条 · 金额以原币计价
        </p>
        {history.error || history.isLoading ? (
          <Empty>{historyEmpty}</Empty>
        ) : (
          <Table
            rows={selectedBills
              .slice(-200)
              .reverse()
              .map(row => ({
                ...row,
                time: new Date(Number(row.ts)).toLocaleString("zh-CN", {
                  timeZone: "Asia/Shanghai",
                }),
              }))}
            columns={[
              ["time", "时间"],
              ["instId", "品种"],
              ["type", "账单类型"],
              ["ccy", "币种"],
              ["balChg", "余额变动"],
              ["pnl", "盈亏"],
              ["fee", "费用/返佣"],
            ]}
          />
        )}
      </Panel>
      <details className="glass-card px-4 py-5 sm:px-8">
        <summary className="cursor-pointer text-sm">
          资产明细 · 交易与资金账户
        </summary>
        <div className="mt-5 space-y-5">
          <Table
            rows={data?.balances ?? []}
            columns={[
              ["ccy", "币种"],
              ["eq", "交易权益（原币）"],
              ["eqUsd", "权益 USD"],
              ["availBal", "可用余额"],
            ]}
          />
          <Table
            rows={data?.funding ?? []}
            columns={[
              ["ccy", "币种"],
              ["bal", "资金余额（原币）"],
              ["availBal", "可用"],
              ["frozenBal", "冻结"],
            ]}
          />
        </div>
      </details>
    </div>
  );
}
