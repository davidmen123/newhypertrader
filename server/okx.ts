import { createHmac, createHash } from "node:crypto";

export type OkxRow = Record<string, string>;
export function okxConfigured() {
  return Boolean(process.env.OKX_API_KEY && process.env.OKX_SECRET_KEY && process.env.OKX_PASSPHRASE);
}
// Fingerprinting keeps records isolated if the configured API account changes.
export function okxAccountKey() {
  if (!okxConfigured()) throw new Error("请先配置欧易只读 API");
  return createHash("sha256").update(process.env.OKX_API_KEY!).digest("hex");
}
export function signOkx(secret: string, timestamp: string, path: string, method = "GET", body = "") {
  return createHmac("sha256", secret).update(`${timestamp}${method}${path}${body}`).digest("base64");
}
export async function okxGet<T>(path: string, params: Record<string, string> = {}, archiveRequest = false): Promise<T[]> {
  okxAccountKey();
  const host = process.env.OKX_API_HOST || "https://www.okx.com";
  if (!["https://www.okx.com", "https://eea.okx.com", "https://us.okx.com"].includes(host)) {
    throw new Error("不支持的 OKX API 域名");
  }
  if (archiveRequest && path !== "/api/v5/account/bills-history-archive") throw new Error("仅允许申请只读历史归档");
  const method = archiveRequest ? "POST" : "GET";
  const body = archiveRequest ? JSON.stringify(params) : "";
  const query = archiveRequest ? "" : new URLSearchParams(params).toString();
  const requestPath = path + (query ? `?${query}` : "");
  const timestamp = new Date().toISOString();
  // Never attach raw request/response objects to errors: they contain credentials.
  let response: Response;
  try {
    response = await fetch(host + requestPath, {
      method, body: body || undefined,
      redirect: "error", signal: AbortSignal.timeout(12000),
      headers: {
        "Content-Type": "application/json",
        "OK-ACCESS-KEY": process.env.OKX_API_KEY!,
        "OK-ACCESS-PASSPHRASE": process.env.OKX_PASSPHRASE!,
        "OK-ACCESS-TIMESTAMP": timestamp,
        "OK-ACCESS-SIGN": signOkx(process.env.OKX_SECRET_KEY!, timestamp, requestPath, method, body),
      },
    });
  } catch { throw new Error("欧易连接失败，请检查服务器网络和 API 域名"); }
  if (!response.ok) throw new Error(`欧易请求失败（HTTP ${response.status}）`);
  const payload = await response.json() as { code: string; data: T[] };
  if (payload.code !== "0" || !Array.isArray(payload.data)) {
    const code = /^\d+$/.test(payload.code) ? payload.code : "unknown";
    throw new Error(`欧易 API 错误 ${code}，请检查读取权限、IP 白名单及服务器时间`);
  }
  return payload.data;
}
export interface OkxValuation {
  totalBal: string; ts: string; details: Record<string, string>;
}
export async function getOkxOverview() {
  const [values, balances, funding, positions] = await Promise.all([
    okxGet<OkxValuation>("/api/v5/asset/asset-valuation", { ccy: "USD" }),
    okxGet<{ details: OkxRow[] }>("/api/v5/account/balance"),
    okxGet<OkxRow>("/api/v5/asset/balances"),
    okxGet<OkxRow>("/api/v5/account/positions"),
  ]);
  const valuation = values[0];
  if (!valuation || !valuation.totalBal || !Number.isFinite(Number(valuation.totalBal))) throw new Error("欧易未返回有效资产估值");
  return { valuation, balances: balances[0]?.details ?? [], funding, positions };
}
