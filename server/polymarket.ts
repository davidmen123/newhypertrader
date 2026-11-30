export const POLYMARKET_WALLET = "0x7635246d691fb826cfdc512e42b6cc67d6501b1e";
// Official collateral proxy: https://docs.polymarket.com/resources/contracts
const COLLATERAL = "0xc011a7e12a19f7b1f670d46f03b03f3342e82dfb";

async function json(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok)
    throw new Error(`Polymarket 数据请求失败 (${response.status})`);
  return response.json();
}

export async function readPolymarketCash() {
  const endpoints = process.env.POLYGON_RPC_URL
    ? [process.env.POLYGON_RPC_URL]
    : ["https://polygon-bor-rpc.publicnode.com", "https://polygon.drpc.org"];
  for (const endpoint of endpoints) {
    try {
      const result = await json(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([
          { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] },
          {
            jsonrpc: "2.0",
            id: 2,
            method: "eth_call",
            params: [{ to: COLLATERAL, data: "0x313ce567" }, "latest"],
          },
          {
            jsonrpc: "2.0",
            id: 3,
            method: "eth_call",
            params: [
              {
                to: COLLATERAL,
                data: `0x70a08231${POLYMARKET_WALLET.slice(2).padStart(64, "0")}`,
              },
              "latest",
            ],
          },
        ]),
      });
      if (!Array.isArray(result)) throw new Error("Invalid RPC batch");
      const read = (id: number) => {
        const row = result.find(row => row.id === id);
        if (row?.error || !/^0x[0-9a-f]+$/i.test(row?.result ?? ""))
          throw new Error("Invalid RPC response");
        return BigInt(row.result);
      };
      if (read(1) !== BigInt(137) || read(2) !== BigInt(6))
        throw new Error("Unexpected collateral network or decimals");
      const units = read(3);
      if (units > BigInt(Number.MAX_SAFE_INTEGER))
        throw new Error("Balance exceeds safe precision");
      return Number(units) / 1e6;
    } catch {
      /* Try the next independent public RPC; never substitute zero. */
    }
  }
  throw new Error("暂时无法读取链上现金余额，请稍后重试；未保存不完整净值。");
}

export async function readPolymarketEquity() {
  const [cash, response] = await Promise.all([
    readPolymarketCash(),
    json(`https://data-api.polymarket.com/v2/value?user=${POLYMARKET_WALLET}`),
  ]);
  const positions = response?.data?.value;
  if (
    response?.data?.proxy_wallet?.toLowerCase() !== POLYMARKET_WALLET ||
    typeof positions !== "number" ||
    !Number.isFinite(positions) ||
    positions < 0
  ) {
    throw new Error("持仓估值返回不完整；未保存净值。");
  }
  // pUSD accounting units, consistent with Polymarket's position valuation.
  return { ts: Date.now(), cash, positions, equity: cash + positions };
}
