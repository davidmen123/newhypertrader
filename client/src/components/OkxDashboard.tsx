import { useState, type ReactNode } from "react";
import { summarizeOkxBills } from "@shared/okxAnalytics";
import { trpc } from "@/lib/trpc";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="glass-card px-5 py-5 sm:px-6"><h3 className="text-base font-light mb-4">{title}</h3>{children}</section>;
}
function Table({ rows, columns }: { rows: Record<string, unknown>[]; columns: [string, string][] }) {
  return <div className="overflow-x-auto"><table className="w-full text-xs text-left"><thead><tr>{columns.map(([k, label]) => <th className="p-2" key={k}>{label}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i} className="border-t border-border/30">{columns.map(([k]) => <td className="p-2 num-display" key={k}>{String(row[k] ?? "—") || "—"}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="text-muted-foreground py-4">暂无记录</p>}</div>;
}
export default function OkxDashboard() {
  const status = trpc.okx.status.useQuery();
  const overview = trpc.okx.overview.useQuery(undefined, { enabled: status.data?.configured === true, staleTime: 30000, retry: false });
  const history = trpc.okx.history.useQuery(undefined, { enabled: status.data?.configured === true, retry: false });
  const snapshot = trpc.okx.snapshot.useMutation();
  const sync = trpc.okx.syncBills.useMutation();
  const importer = trpc.okx.importBills.useMutation();
  const [selectedCurrency, setCurrency] = useState("USDT");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const records = history.data ?? [];
  const equity = records.filter(r => r.kind === "equity").map(r => ({ time: Number(r.ts), equity: Number(r.payload.totalBal) }));
  const bills = records.filter(r => r.kind === "bill").map(r => r.payload);
  const currencies = Array.from(new Set(bills.map(b => String(b.ccy)))).sort();
  const currency = currencies.includes(selectedCurrency) ? selectedCurrency : currencies[0] ?? "USDT";
  const summary = summarizeOkxBills(bills, currency);
  const data = overview.data;
  async function refresh() {
    setBusy(true); setMessage("正在保存净值并回补账单…");
    try {
      await snapshot.mutateAsync();
      let after: string | undefined;
      let count = 0;
      do {
        const result = await sync.mutateAsync({ after });
        count += result.count; after = result.next ?? undefined;
        setMessage(`已同步 ${count} 条账单…`);
        if (after) await new Promise(resolve => setTimeout(resolve, 500));
      } while (after);
      await Promise.all([history.refetch(), overview.refetch()]);
      setMessage(`已同步 ${count} 条账单。API 可用窗口之前的历史仍需补充归档账单。`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "同步失败"); }
    finally { setBusy(false); }
  }
  if (status.isLoading) return <Panel title="欧易账户">正在检查连接…</Panel>;
  if (status.error) return <Panel title="欧易账户">{status.error.message}</Panel>;
  if (!status.data?.configured) return <Panel title="欧易账户 · 待连接"><p className="text-sm text-muted-foreground">尚未配置只读 API。完成服务器配置后，即可查看交易、资金及赚币账户的资产和历史记录。</p></Panel>;
  return <div className="space-y-5">
    <Panel title="欧易账户 · 数据覆盖范围">
      <p className="text-sm text-muted-foreground">当前凭据对应账户的交易、资金及赚币资产，以欧易统一 USD 估值为准；不自动包含其他子账户。历史账单不代表完整历史净值，资产变化也不等于收益。</p>
      <div className="flex flex-wrap gap-3 mt-4"><button className="pill-tab" disabled={busy} onClick={refresh}>{busy ? "同步中…" : "同步历史并保存净值"}</button>
      <label className="pill-tab cursor-pointer">导入归档账单 JSON<input aria-label="导入欧易原始账单 JSON" type="file" accept=".json" className="hidden" disabled={busy || importer.isPending} onChange={async e => {
        const file = e.target.files?.[0]; if (!file) return;
        try { const rows = JSON.parse(await file.text()); const result = await importer.mutateAsync(rows); await history.refetch(); setMessage(`已导入 ${result.count} 条账单`); }
        catch (error) { setMessage(error instanceof Error ? error.message : "导入失败"); }
        e.target.value = "";
      }} /></label></div>
      <p role="status" className="text-sm mt-3">{message}</p>
      <p className="text-sm text-destructive">{overview.error?.message || history.error?.message}</p>
    </Panel>
    <Panel title="账户概览 · USD">
      {overview.isLoading ? <p>正在读取资产…</p> : data && <><div className="text-3xl num-display mb-4">${Number(data.valuation.totalBal).toLocaleString(undefined, { maximumFractionDigits: 2 })}</div><Table rows={Object.entries(data.valuation.details).map(([name, value]) => ({ name: ({ trading: "交易账户（现货、杠杆及合约）", funding: "资金账户", earn: "赚币账户", classic: "经典账户" } as Record<string, string>)[name] ?? name, value }))} columns={[["name", "账户"], ["value", "资产估值 USD"]]} /><p className="text-xs text-muted-foreground mt-3">估值时间：{new Date(Number(data.valuation.ts)).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}</p></>}
    </Panel>
    <Panel title="账户净值 · USD"><p className="text-xs text-muted-foreground mb-4">仅展示已保存快照；首次接入以前的净值暂不可还原。此图不扣除充提资金。</p>{equity.length ? <ResponsiveContainer width="100%" height={260}><LineChart data={equity}><XAxis dataKey="time" tickFormatter={t => new Date(t).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" })}/><YAxis domain={["auto", "auto"]}/><Tooltip labelFormatter={t => new Date(Number(t)).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}/><Line dataKey="equity" name="资产 USD" stroke="var(--primary)" dot={equity.length === 1}/></LineChart></ResponsiveContainer> : <p className="text-sm">同步后开始保存净值。</p>}</Panel>
    <Panel title="交易账户资产"><Table rows={data?.balances ?? []} columns={[["ccy", "币种"], ["eq", "权益（原币）"], ["eqUsd", "权益 USD"], ["availBal", "可用余额（原币）"]]}/></Panel>
    <Panel title="资金账户资产"><Table rows={data?.funding ?? []} columns={[["ccy", "币种"], ["bal", "余额（原币）"], ["availBal", "可用"], ["frozenBal", "冻结"]]}/></Panel>
    <Panel title="当前持仓"><Table rows={data?.positions ?? []} columns={[["instId", "品种"], ["posSide", "方向"], ["pos", "数量（衍生品为张）"], ["avgPx", "均价"], ["upl", "浮盈亏（结算币）"], ["ccy", "结算币"], ["lever", "杠杆"]]}/></Panel>
    <Panel title="每日账单盈亏 · 按原币统计">
      <p className="text-xs text-muted-foreground mb-3">已获取账单中的盈亏及费用，不含未实现盈亏变化；现货完整收益还需成本核算，不能用此图替代账户总收益。</p>
      <select aria-label="盈亏结算币种" value={currency} onChange={e => setCurrency(e.target.value)} className="bg-background border rounded px-3 py-2 mb-4">{(currencies.length ? currencies : ["USDT"]).map(c => <option key={c}>{c}</option>)}</select>
      {summary.daily.length ? <ResponsiveContainer width="100%" height={260}><LineChart data={summary.daily}><XAxis dataKey="date"/><YAxis/><Tooltip/><Line dataKey="pnl" name={`每日盈亏 ${currency}`} stroke="#38bdf8"/><Line dataKey="cumulative" name={`累计盈亏 ${currency}`} stroke="#a78bfa"/></LineChart></ResponsiveContainer> : <p className="text-sm">尚无已同步账单</p>}
      <Table rows={summary.symbols} columns={[["symbol", "品种"], ["pnl", `账单盈亏及费用（${currency}）`]]}/>
    </Panel>
    <Panel title="历史账单 · 成交、费用及资金变动"><p className="text-xs text-muted-foreground mb-4">已保存 {bills.length} 条，以下显示最近 200 条。按原币保留金额，未将内部划转或不同币种金额相加为收益；完整收益、每日盈亏及账户评分仍待历史核对。</p><Table rows={bills.slice(-200).reverse().map(row => ({ ...row, time: new Date(Number(row.ts)).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }) }))} columns={[["time", "时间"], ["instId", "品种"], ["type", "账单类型"], ["ccy", "币种"], ["balChg", "余额变动"], ["pnl", "盈亏"], ["fee", "费用/返佣"]]}/></Panel>
  </div>;
}
