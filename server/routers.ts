import { communityContentRouter } from "./routers/community-content.js";
import { z } from "zod";
import { spotJournalRouter } from "./routers/spot-journal.js";
import { coursesRouter } from "./routers/courses.js";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies.js";
import { systemRouter } from "./_core/systemRouter.js";
import { ownerProcedure, publicProcedure, router } from "./_core/trpc.js";
import { isAdminKeyConfigured } from "./_core/adminKey.js";
import { deribitRouter } from "./routers/deribit.js";
import { calendarRouter } from "./routers/calendar.js";
import { bitgetRouter } from "./routers/bitget.js";
import { hyperliquidRouter } from "./routers/hyperliquid.js";
import { okxRouter } from "./routers/okx.js";
import { polymarketRouter } from "./routers/polymarket.js";
import { feedbackRouter } from "./routers/feedback.js";
import { assistantRouter } from "./routers/assistant.js";
import { marketScannerRouter } from "./routers/marketScanner.js";
import { incrementPageViews, getPageViews, logVisitor, updateVisitorDuration, getVisitorSummary, getVisitorLogCount, getDailyVisitorStats, getVisitorDeviceStats, getVisitorOsStats, getVisitorBrowserStats, getVisitorHourlyStats, getVisitorDailyHourlyStats, getVisitorGeoStats, getRecentVisitors } from "./db.js";
import { getIpGeo, isTimezoneMismatch } from "./_core/ipGeo.js";
import { parseUserAgent } from "./_core/userAgent.js";

function getClientIp(req: { headers: Record<string, string | string[] | undefined> }): string {
  // On Vercel, x-vercel-forwarded-for is set by the edge and contains only the
  // real client IP, so prefer it over the client-spoofable x-forwarded-for.
  const ip =
    req.headers["x-vercel-forwarded-for"] ||
    req.headers["x-forwarded-for"] ||
    req.headers["x-real-ip"] ||
    req.headers["remote-addr"];
  if (Array.isArray(ip)) return ip[0] || "unknown";
  if (typeof ip === "string") {
    const parts = ip.split(",");
    return parts[0].trim() || "unknown";
  }
  return "unknown";
}

// Drop the last group of the address before storing so we keep an anonymized
// visitor identifier (good enough for de-duping) without persisting a full,
// re-identifiable IP. Geo lookup is done on the full IP first, then discarded.
function maskIp(ip: string): string {
  if (!ip || ip === "unknown") return "unknown";
  if (ip.includes(":")) {
    const groups = ip.split(":");
    return groups.slice(0, 4).join(":") + "::";
  }
  const octets = ip.split(".");
  if (octets.length === 4) return `${octets[0]}.${octets[1]}.${octets[2]}.0`;
  return ip;
}

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  courses: coursesRouter,
  spotJournal: spotJournalRouter,
  communityContent: communityContentRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    // Lets the back office check a key before it starts rendering. Succeeding is
    // the whole answer, so there is nothing to return.
    adminStatus: ownerProcedure.query(() => ({ ok: true as const })),
    // Tells the login form whether the deployment has a key set at all, so a
    // missing ADMIN_KEY reads as "not configured" instead of "wrong password"
    // forever. Deliberately says nothing about what the key is.
    adminKeyConfigured: publicProcedure.query(() => ({ configured: isAdminKeyConfigured() })),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      const res = ctx.res as typeof ctx.res & {
        clearCookie?: (name: string, options?: unknown) => void;
      };
      if (typeof res.clearCookie === "function") {
        res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      } else {
        ctx.res.setHeader("Set-Cookie", `${COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=None; Secure`);
      }
      return {
        success: true,
      } as const;
    }),
  }),

  deribit: deribitRouter,
  bitget: bitgetRouter,
  hyperliquid: hyperliquidRouter,
  okx: okxRouter,
  polymarket: polymarketRouter,
  calendar: calendarRouter,
  feedback: feedbackRouter,
  assistant: assistantRouter,
  marketScanner: marketScannerRouter,

  pageViews: router({
    // Called on each page load to increment counter and return total
    increment: publicProcedure.mutation(async () => {
      const count = await incrementPageViews();
      return { count };
    }),
    // Just read the current count without incrementing
    get: publicProcedure.query(async () => {
      const count = await getPageViews();
      return { count };
    }),
  }),

  analytics: router({
    track: publicProcedure
      .input(
        z.object({
          page: z.string().optional(),
          duration: z.number().optional(),
          userAgent: z.string().optional(),
          referrer: z.string().optional(),
          // IANA timezone reported by the browser (e.g. "Asia/Shanghai").
          timezone: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!process.env.DATABASE_URL) {
          console.error("[Analytics] Track API failed: DATABASE_URL environment variable is not set");
          return { success: false, error: "Database configuration error" };
        }

        try {
          const { deviceType, os, browser } = parseUserAgent(input.userAgent);
          const fullIp = getClientIp(ctx.req);

          let region: string | undefined;
          let city: string | undefined;
          let isProxy = false;
          try {
            const geo = await getIpGeo(fullIp);
            region = geo.region || undefined;
            city = geo.city || undefined;
            // Suspected proxy: ip-api flags the egress as proxy/hosting, or
            // the browser timezone disagrees with the IP's country.
            const isChinaIp = geo.countryCode ? geo.countryCode === "CN" : undefined;
            isProxy = Boolean(geo.proxy) || Boolean(geo.hosting) || isTimezoneMismatch(input.timezone, isChinaIp);
          } catch (e) {
            console.warn("[Analytics] IP geo lookup failed, skipping:", e);
          }

          const id = await logVisitor({
            ip: maskIp(fullIp),
            userAgent: input.userAgent ?? undefined,
            deviceType,
            os,
            browser,
            page: input.page ?? undefined,
            referrer: input.referrer ?? undefined,
            duration: input.duration ?? undefined,
            region,
            city,
            isProxy,
          });

          return { success: true, id };
        } catch (error) {
          console.error("[Analytics] Track API error:", error);
          return { success: false, error: String(error) };
        }
      }),

    // Updates the dwell time onto an existing visit row (from track) rather
    // than inserting a new one, so a single visit stays a single row.
    updateDuration: publicProcedure
      .input(z.object({ id: z.number(), duration: z.number() }))
      .mutation(async ({ input }) => {
        await updateVisitorDuration(input.id, input.duration);
        return { success: true };
      }),

    // One aggregate round trip for the whole dashboard: all stat slices run in
    // parallel server-side and come back in a single payload. The 5s/10s per-widget
    // polling of the old per-section endpoints is replaced by one 30s refetch.
    // Owner-only: visitor rows carry approximate location and device details.
    overview: ownerProcedure
      .input(
        z.object({
          startDate: z.string().optional(),
          endDate: z.string().optional(),
        }).optional()
      )
      .query(async ({ input }) => {
        const range = { startDate: input?.startDate, endDate: input?.endDate };
        const [summary, daily, device, os, browser, hourly, dailyHourly, geo, recent, totalRecords] = await Promise.all([
          getVisitorSummary(range),
          getDailyVisitorStats(range),
          getVisitorDeviceStats(range),
          getVisitorOsStats(range),
          getVisitorBrowserStats(range),
          getVisitorHourlyStats(range),
          getVisitorDailyHourlyStats(range),
          getVisitorGeoStats(range),
          getRecentVisitors(15),
          getVisitorLogCount(),
        ]);
        return { summary, daily, device, os, browser, hourly, dailyHourly, geo, recent, totalRecords };
      }),
  }),
});

export type AppRouter = typeof appRouter;
