import { timingSafeEqual } from "node:crypto";
import { snapshotOkx } from "../../server/routers/okx.js";
import { okxConfigured } from "../../server/okx.js";

export default async function handler(req: any, res: any) {
  const secret = process.env.CRON_SECRET;
  const supplied = Buffer.from(String(req.headers?.authorization ?? ""));
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return res.status(401).json({ ok: false });
  }
  if (!okxConfigured()) return res.status(200).json({ skipped: true });
  try { await snapshotOkx(); return res.status(200).json({ ok: true }); }
  catch { return res.status(500).json({ ok: false, error: "OKX snapshot failed" }); }
}
