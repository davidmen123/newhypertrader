import { showPositionByValue } from "@/lib/positionVisibility";
import { trpc } from "@/lib/trpc";
import { useLang } from "@/contexts/LangContext";
import { RefreshCw, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OBSERVATION_POSITION_MAX_USDC } from "@/lib/reviewObservation";
import { marketPriceDecimals } from "@/lib/marketFormat";

type HyperliquidPosition = {
  category: string;
  symbol: string;
  marginCoin: string;
  posSide: string;
  marginMode: string;
  total: string;
  available: string;
  positionValue: string;
  marginUsed: string;
  leverage: string;
  avgPrice: string;
  markPrice: string;
  unrealisedPnl: string;
  fundingFee: string;
  liquidationPrice: string;
  takeProfitPrice: string;
  stopLossPrice: string;
  takeProfitTargets?: Array<{ price: string; size: string }>;
  stopLossTargets?: Array<{ price: string; size: string }>;
  profitRate: string;
  updatedTime: string;
};

function num(value: string | number | null | undefined) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function fmt(value: string | number | null | undefined, decimals = 2) {
  const n = num(value);
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtPositionPrice(value: string | number | null | undefined) {
  return fmt(value, marketPriceDecimals(value));
}

function fmtPositionQuantity(
  quantity: string | number | null | undefined,
  markPrice: string | number | null | undefined,
) {
  return fmt(quantity, Math.abs(num(markPrice)) > 10_000 ? 3 : 2);
}

function signed(value: string | number | null | undefined, decimals = 2) {
  const n = num(value);
  return `${n > 0 ? "+" : ""}${fmt(n, decimals)}`;
}

function leverageLabel(value: string | number | null | undefined) {
  const leverage = num(value);
  if (leverage <= 0) return "";
  return `${leverage.toLocaleString("en-US", { maximumFractionDigits: 2 })}×`;
}

function pnlColor(value: string | number | null | undefined) {
  const n = num(value);
  if (n > 0) return "text-profit";
  if (n < 0) return "text-loss";
  return "text-muted-foreground";
}

function isObservationPosition(value: string | number | null | undefined) {
  const positionValue = Math.abs(num(value));
  return positionValue > 0 && positionValue <= OBSERVATION_POSITION_MAX_USDC;
}

function ObservationPositionTag({ lang }: { lang: string }) {
  const isZh = lang === "zh";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="inline-flex cursor-help items-center rounded-full border border-amber-500/30 bg-amber-500/8 px-1.5 py-0.5 text-amber-600 dark:text-amber-400"
          style={{ fontSize: "0.56rem", lineHeight: 1 }}
        >
          {isZh ? "观察仓" : "Watch"}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64 text-xs" style={{ fontSize: "0.7rem" }}>
        {isZh
          ? "仓位价值不超过 100 USDC，可能为观察性仓位；仅按仓位规模识别，不代表后续一定加仓。"
          : "Position value is 100 USDC or less. It may be an observational position; this label is based only on size and does not imply a future increase."}
      </TooltipContent>
    </Tooltip>
  );
}

type PositionTarget = { price: string; size: string };

function normalizedTargets(targets: PositionTarget[] | undefined, legacyPrices: string, positionSize: string) {
  if (targets?.length) return targets.filter((target) => num(target.price) > 0);
  return legacyPrices
    .split("/")
    .map((price) => price.trim())
    .filter((price) => num(price) > 0)
    .map((price) => ({ price, size: positionSize }));
}

function ProjectedTarget({
  position,
  target,
  kind,
  accountEquity,
  lang,
}: {
  position: HyperliquidPosition;
  target: PositionTarget;
  kind: "takeProfit" | "stopLoss";
  accountEquity: number;
  lang: string;
}) {
  const isZh = lang === "zh";
  const entry = num(position.avgPrice);
  const price = num(target.price);
  const positionSize = Math.abs(num(position.total));
  const targetSize = Math.min(Math.abs(num(target.size)) || positionSize, positionSize);
  const pnl = (position.posSide === "long" ? price - entry : entry - price) * targetSize;
  const equityPct = accountEquity > 0 ? (pnl / accountEquity) * 100 : null;
  const tone = pnl > 0 ? "text-profit" : pnl < 0 ? "text-loss" : "text-muted-foreground";
  const targetTone = kind === "takeProfit" ? "text-profit" : "text-loss";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className={`cursor-help border-b border-dashed border-current ${targetTone}`}>
          {target.price}
        </span>
      </TooltipTrigger>
      <TooltipContent className="w-64 space-y-1.5 p-3" style={{ fontSize: "0.68rem" }}>
        <div className="font-medium">
          {kind === "takeProfit" ? (isZh ? "止盈目标" : "Take-profit target") : (isZh ? "止损目标" : "Stop-loss target")}
          <span className="ml-2 num-display">{target.price}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="opacity-70">{pnl >= 0 ? (isZh ? "预计盈利" : "Projected profit") : (isZh ? "预计亏损" : "Projected loss")}</span>
          <span className={`num-display ${tone}`}>{signed(pnl, 2)} USDC</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="opacity-70">{isZh ? "占当前账户净值" : "Of current equity"}</span>
          <span className={`num-display ${tone}`}>{equityPct == null ? "—" : `${signed(equityPct, 2)}%`}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="opacity-70">{isZh ? "测算数量" : "Estimated size"}</span>
          <span className="num-display">{fmt(targetSize, 2)}</span>
        </div>
        <div className="border-t border-current/15 pt-1.5 opacity-60">
          {isZh
            ? "按开仓均价及目标委托数量估算；未计手续费、资金费、滑点及部分成交影响。"
            : "Estimated from entry price and target-order size; excludes fees, funding, slippage and partial fills."}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

function PositionTargets({ position, accountEquity, lang }: { position: HyperliquidPosition; accountEquity: number; lang: string }) {
  const takeProfits = normalizedTargets(position.takeProfitTargets, position.takeProfitPrice, position.total);
  const stopLosses = normalizedTargets(position.stopLossTargets, position.stopLossPrice, position.total);
  const renderTargets = (targets: PositionTarget[], kind: "takeProfit" | "stopLoss") => targets.length > 0
    ? targets.map((target, index) => (
      <span key={`${kind}-${target.price}-${index}`} className="inline-flex items-center gap-1">
        {index > 0 && <span className="text-muted-foreground">/</span>}
        <ProjectedTarget position={position} target={target} kind={kind} accountEquity={accountEquity} lang={lang} />
      </span>
    ))
    : <span>—</span>;

  return (
    <span className="inline-flex flex-wrap items-center gap-1 whitespace-nowrap">
      {renderTargets(takeProfits, "takeProfit")}
      <span className="text-muted-foreground">/</span>
      {renderTargets(stopLosses, "stopLoss")}
    </span>
  );
}

export default function PositionsTable({ accountId, sharedOverview = false }: { accountId?: string; sharedOverview?: boolean } = {}) {
  const { tr, lang } = useLang();
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const { data, isLoading, error, refetch, isFetching } = trpc.hyperliquid.positions.useQuery(
    { accountId },
    { refetchInterval: 15_000 }
  );
  const { data: accountOverview } = trpc.hyperliquid.accountOverview.useQuery(
    { accountId },
    { enabled: !sharedOverview, refetchInterval: 30_000, refetchOnWindowFocus: false }
  );
  const accountEquity = num(accountOverview?.totalEquityUsdc);

  const allPositions = ((data ?? []) as HyperliquidPosition[])
    .filter((p) => Math.abs(num(p.total)) > 0);
  const positions = allPositions
    .filter(showPositionByValue)
    .sort((a, b) => Math.abs(num(b.positionValue)) - Math.abs(num(a.positionValue)));
  const totalUnrealized = allPositions.reduce((sum, p) => sum + num(p.unrealisedPnl), 0);
  const totalFundingFee = allPositions.reduce((sum, p) => sum + num(p.fundingFee), 0);

  return (
    <div className="glass-card px-4 sm:px-8 py-5 sm:py-7 fade-in">
      <div className="flex items-center justify-between mb-5 sm:mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-light" style={{ fontFamily: "Cormorant Garamond, serif" }}>
            {tr.positions}
            {positions.length > 0 && <span className="ml-2 text-muted-foreground text-lg">({positions.length})</span>}
          </h2>
          <div className="mt-2" style={{ width: 40, height: 1, background: "rgb(215 187 114 / 62%)" }} />
        </div>
        <button onClick={() => refetch()} className="text-muted-foreground hover:text-foreground transition-colors p-1">
          <RefreshCw size={13} className={isFetching ? "animate-spin" : ""} />
        </button>
      </div>

      {isLoading && <div className="text-muted-foreground text-sm animate-pulse py-4">{tr.loading}</div>}
      {error && <div className="text-loss text-sm py-2">{error.message}</div>}

      {!isLoading && !error && positions.length === 0 && (
        <div className="text-muted-foreground text-center py-10 tracking-widest uppercase" style={{ fontSize: "0.75rem" }}>
          {tr.noPositions}
        </div>
      )}

      {positions.length > 0 && (
        <>
          <div
            className="flex flex-wrap gap-x-6 gap-y-2 mb-4 px-4 py-2.5 rounded-lg"
            style={{ background: "var(--surface-subtle)", border: "1px solid var(--panel-border)" }}
          >
            <div>
              <span className="text-muted-foreground tracking-widest uppercase" style={{ fontSize: "0.6rem" }}>
                {t("未实现盈亏", "Unrealized PnL")}
              </span>
              <div className={`num-display ${pnlColor(totalUnrealized)}`} style={{ fontSize: "0.9rem" }}>
                {signed(totalUnrealized, 2)}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground tracking-widest uppercase" style={{ fontSize: "0.6rem" }}>
                {t("资金费", "Funding Fee")}
              </span>
              <div className={`num-display ${pnlColor(totalFundingFee)}`} style={{ fontSize: "0.9rem" }}>
                {signed(totalFundingFee, 2)}
              </div>
            </div>
          </div>

          <div className="positions-table-scrollbar hidden sm:block overflow-x-auto">
            <table className="minimal-table positions-compact-table min-w-[1040px] [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap [&_td]:align-middle">
              <thead>
                <tr>
                  <th>{t("市场", "Market")}</th>
                  <th>
                    <span className="inline-flex items-center gap-1">
                      {t("方向", "Side")}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Info className="text-muted-foreground/60 cursor-help" style={{ width: "12px", height: "12px" }} />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-64 text-xs" style={{ fontSize: "0.7rem" }}>
                          {t(
                            "显示持仓方向及交易所设置的杠杆倍数；杠杆倍数不代表实际单笔风险。",
                            "Shows position side and configured leverage. Leverage does not equal the actual risk per trade."
                          )}
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  </th>
                  <th>{t("数量", "Size")}</th>
                  <th>
                    <span className="inline-flex items-center gap-1">
                      {t("仓位价值", "Position Value")}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Info className="text-muted-foreground/60 cursor-help" style={{ width: "12px", height: "12px" }} />
                        </TooltipTrigger>
                        <TooltipContent className="text-xs" style={{ fontSize: "0.7rem" }}>
                          {t("显示当前的持仓市值（数量*标记价）", "Position value at current mark price")}
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  </th>
                  <th>{t("均价", "Avg Price")}</th>
                  <th>{t("标记价", "Mark")}</th>
                  <th>{t("止盈 / 止损", "Take Profit / Stop Loss")}</th>
                  <th>
                    <span className="inline-flex items-center gap-1">
                      {t("保证金", "Margin")}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Info className="text-muted-foreground/60 cursor-help" style={{ width: "12px", height: "12px" }} />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-64 text-xs" style={{ fontSize: "0.7rem" }}>
                          {t(
                            "显示保证金金额及全仓/逐仓模式。",
                            "Shows margin and cross/isolated mode."
                          )}
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  </th>
                  <th>{t("盈亏（ROE）", "PnL (ROE)")}</th>
                  <th>{t("资金费", "Funding")}</th>
                  <th>{t("强平价", "Liq.")}</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((p) => {
                  const isSpot = p.category === "SPOT";
                  const isLong = p.posSide === "long";
                  return (
                    <tr key={`${p.category}-${p.symbol}-${p.posSide}`}>
                      <td className="text-foreground font-medium">{p.symbol}</td>
                      <td>
                        <span className={`${isSpot ? "text-foreground" : isLong ? "text-profit" : "text-loss"} whitespace-nowrap`}>
                          {isSpot ? t("现货持有", "Spot holding") : isLong ? t("多", "Long") : t("空", "Short")}
                          {!isSpot && leverageLabel(p.leverage) ? ` ${leverageLabel(p.leverage)}` : ""}
                        </span>
                      </td>
                      <td>{fmtPositionQuantity(p.total, p.markPrice)}</td>
                      <td>
                        <span className="inline-flex items-center gap-1.5">
                          <span>{fmt(p.positionValue, 0)}</span>
                          {isObservationPosition(p.positionValue) && <ObservationPositionTag lang={lang} />}
                        </span>
                      </td>
                      <td>{fmtPositionPrice(p.avgPrice)}</td>
                      <td>{fmtPositionPrice(p.markPrice)}</td>
                      <td>{isSpot ? "—" : <PositionTargets position={p} accountEquity={accountEquity} lang={lang} />}</td>
                      <td>
                        {isSpot ? "—" : (
                          <>
                            {fmt(p.marginUsed, 2)}{" "}
                            <span className="text-muted-foreground whitespace-nowrap" style={{ fontSize: "0.58rem" }}>
                              {p.marginMode === "isolated" ? t("逐仓", "Isolated") : t("全仓", "Cross")}
                            </span>
                          </>
                        )}
                      </td>
                      <td>
                        <span className={`inline-flex items-baseline whitespace-nowrap ${pnlColor(p.unrealisedPnl)}`}>
                          <span>{signed(p.unrealisedPnl, 2)}</span>
                          <span className="ml-1" style={{ fontSize: "0.68rem" }}>
                            ({signed(num(p.profitRate) * 100, 2)}%)
                          </span>
                        </span>
                      </td>
                      <td>{isSpot ? "—" : <span className={pnlColor(p.fundingFee)}>{signed(p.fundingFee, 2)}</span>}</td>
                      <td>{!isSpot && num(p.liquidationPrice) > 0 ? fmt(p.liquidationPrice, 2) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="sm:hidden flex flex-col gap-2">
            {positions.map((p) => {
              const isSpot = p.category === "SPOT";
              const isLong = p.posSide === "long";
              const leverage = leverageLabel(p.leverage);
              const marginMode = p.marginMode === "isolated" ? t("逐仓", "Isolated") : t("全仓", "Cross");
              return (
                <div
                  key={`${p.category}-${p.symbol}-${p.posSide}`}
                  className="rounded-xl px-4 py-4"
                  style={{ background: "var(--surface-subtle)", border: "1px solid var(--panel-border)" }}
                >
                  <div className="grid grid-cols-3 gap-x-3 gap-y-5">
                    <div className="min-w-0">
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{t("市场", "Market")}</div>
                      <div className="mt-1 truncate font-medium text-foreground" style={{ fontSize: "0.9rem" }}>{p.symbol}</div>
                      <div className={`mt-0.5 ${isSpot ? "text-foreground" : isLong ? "text-profit" : "text-loss"}`} style={{ fontSize: "0.68rem" }}>
                        {isSpot ? t("现货持有", "Spot holding") : isLong ? t("多", "Long") : t("空", "Short")}{!isSpot && leverage ? ` ${leverage}` : ""}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{t("数量", "Size")}</div>
                      <div className="num-display mt-1 truncate" style={{ fontSize: "0.9rem" }}>{fmtPositionQuantity(p.total, p.markPrice)}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{t("盈亏（ROE）", "PnL (ROE)")}</div>
                      <div className={`num-display mt-1 leading-tight ${pnlColor(p.unrealisedPnl)}`} style={{ fontSize: "0.84rem" }}>
                        {signed(p.unrealisedPnl, 2)}
                      </div>
                      <div className={`num-display mt-0.5 ${pnlColor(p.profitRate)}`} style={{ fontSize: "0.68rem" }}>
                        ({signed(num(p.profitRate) * 100, 2)}%)
                      </div>
                    </div>

                    <div>
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{isSpot ? t("成本均价", "Avg Cost") : t("开仓价格", "Entry Price")}</div>
                      <div className="num-display mt-1" style={{ fontSize: "0.84rem" }}>{fmtPositionPrice(p.avgPrice)}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{t("标记价格", "Mark Price")}</div>
                      <div className="num-display mt-1" style={{ fontSize: "0.84rem" }}>{fmtPositionPrice(p.markPrice)}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{t("强平价格", "Liq. Price")}</div>
                      <div className="num-display mt-1" style={{ fontSize: "0.84rem" }}>
                        {!isSpot && num(p.liquidationPrice) > 0 ? fmt(p.liquidationPrice, 2) : "—"}
                      </div>
                    </div>

                    <div>
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{t("仓位价值", "Position Value")}</div>
                      <div className="num-display mt-1 flex items-center gap-1.5" style={{ fontSize: "0.84rem" }}>
                        <span>{fmt(p.positionValue, 0)}</span>
                        {isObservationPosition(p.positionValue) && <ObservationPositionTag lang={lang} />}
                      </div>
                      <div className="text-muted-foreground" style={{ fontSize: "0.62rem" }}>USDC</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{isSpot ? t("可用数量", "Available") : t("保证金", "Margin")}</div>
                      <div className="num-display mt-1" style={{ fontSize: "0.84rem" }}>{isSpot ? fmt(p.available, 2) : fmt(p.marginUsed, 2)}</div>
                      {!isSpot && <div className="text-muted-foreground" style={{ fontSize: "0.62rem" }}>{marginMode}</div>}
                    </div>
                    <div>
                      <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{t("止盈 / 止损", "TP / SL")}</div>
                      <div className="num-display mt-1 leading-tight" style={{ fontSize: "0.78rem" }}>
                        {isSpot ? "—" : <PositionTargets position={p} accountEquity={accountEquity} lang={lang} />}
                      </div>
                    </div>
                  </div>

                  {!isSpot && <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--panel-border)" }}>
                    <div className="text-muted-foreground" style={{ fontSize: "0.68rem" }}>{t("资金费", "Funding")}</div>
                    <div className={`num-display mt-1 ${pnlColor(p.fundingFee)}`} style={{ fontSize: "0.82rem" }}>
                      {signed(p.fundingFee, 2)}
                    </div>
                  </div>}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
