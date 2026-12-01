import { timingSafeEqual } from "node:crypto";
import {
  ensurePreviousPolymarketMonthEnd,
  snapshotPolymarket,
} from "../../server/routers/polymarket.js";

export default async function handler(req: any, res: any) {
  const secret = process.env.CRON_SECRET;
  const supplied = Buffer.from(String(req.headers?.authorization ?? ""));
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (
    !secret ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  ) {
    return res.status(401).json({ ok: false });
  }
  try {
    await snapshotPolymarket();
    const historical = await ensurePreviousPolymarketMonthEnd();
    if (!historical.ok)
      return res
        .status(502)
        .json({ ok: false, error: "Monthly snapshot failed" });
    return res.status(200).json({ ok: true });
  } catch {
    return res
      .status(502)
      .json({ ok: false, error: "Polymarket snapshot failed" });
  }
}
