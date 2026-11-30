import { POLYMARKET_WALLET } from "./polymarket.js";

const TOKENS = [
  "0xc011a7e12a19f7b1f670d46f03b03f3342e82dfb", // pUSD
  "0x2791bca1f2de4661ed88a30c99a7a9449aa84174", // legacy USDC.e
];

/** Retrieve a day's position snapshot and its contemporaneous on-chain cash.
 * Throws on missing prices or archive data; never manufacture historical points. */
export async function historicalPolymarketPoint(
  date: string,
  allowEstimate = false
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
  )
    throw new Error("日期格式错误");
  let response: Response;
  try {
    response = await fetch(
      `https://data-api.polymarket.com/v2/positions/snapshot?user=${POLYMARKET_WALLET}&date=${date}&limit=1000`,
      { signal: AbortSignal.timeout(25000) }
    );
  } catch {
    throw new Error("历史持仓请求超时或网络连接失败");
  }
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? "历史持仓接口限流（429），请稍后重试"
        : `历史持仓读取失败（HTTP ${response.status}）`
    );
  const snapshot = await response.json();
  const s = snapshot?.summary;
  const expectedCut = new Date(Date.parse(`${date}T00:00:00Z`) + 86400000);
  if (
    !s ||
    s.date !== date ||
    Date.parse(s.cut) !== expectedCut.getTime() ||
    !Number.isSafeInteger(s.closed_block) ||
    s.closed_block <= 0 ||
    typeof s.value !== "number" ||
    !Number.isFinite(s.value) ||
    s.value < 0 ||
    typeof s.value_by_source?.basis !== "number" ||
    !Number.isFinite(s.value_by_source.basis) ||
    s.value_by_source.basis < 0 ||
    (!allowEstimate && s.value_by_source.basis !== 0)
  )
    throw new Error("历史持仓缺少可核对价格或区块，未写入");
  const block = `0x${s.closed_block.toString(16)}`;
  const rpc = process.env.POLYGON_RPC_URL || "https://polygon.drpc.org";
  const params = TOKENS.flatMap((token, i) => [
    {
      jsonrpc: "2.0",
      id: i * 2 + 2,
      method: "eth_getCode",
      params: [token, block],
    },
    {
      jsonrpc: "2.0",
      id: i * 2 + 3,
      method: "eth_call",
      params: [
        {
          to: token,
          data: `0x70a08231${POLYMARKET_WALLET.slice(2).padStart(64, "0")}`,
        },
        block,
      ],
    },
  ]);
  let chain: Response;
  try {
    chain = await fetch(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify([
        { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] },
        ...params,
      ]),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new Error("历史现金节点超时或网络连接失败");
  }
  if (!chain.ok)
    throw new Error(`历史现金节点请求失败（HTTP ${chain.status}）`);
  const results = await chain.json();
  if (!Array.isArray(results)) throw new Error("历史现金响应无效");
  const get = (id: number) => {
    const row = results.find((r: any) => r.id === id);
    if (
      !row ||
      row.error ||
      typeof row.result !== "string" ||
      !/^0x[0-9a-f]*$/i.test(row.result)
    )
      throw new Error(
        row?.error
          ? `历史现金节点返回错误（RPC ${String(row.error.code ?? "未知").slice(0, 20)}）`
          : "历史现金数据不可用"
      );
    return row.result;
  };
  if (get(1) !== "0x89") throw new Error("历史现金网络错误");
  let units = BigInt(0);
  for (let i = 0; i < TOKENS.length; i++) {
    const code = get(i * 2 + 2),
      balance = get(i * 2 + 3);
    if (code === "0x") {
      if (balance !== "0x" && balance !== "0x0")
        throw new Error("历史代币数据不一致");
      continue;
    }
    if (balance === "0x") throw new Error("历史余额不可用");
    units += BigInt(balance);
  }
  if (units > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("历史余额超过精度范围");
  const cash = Number(units) / 1e6;
  return {
    ts: expectedCut.getTime() - 1,
    cash,
    positions: s.value as number,
    equity: (cash + s.value) as number,
    estimated: s.value_by_source.basis > 0,
  };
}
