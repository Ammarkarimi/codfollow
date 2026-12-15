import type { NextRequest } from "next/server";

/* In-memory sliding-window rate limit (per server instance; good enough to blunt abuse spikes). */

const hits = new Map<string, number[]>();

export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3600_000) hits.delete(k);
  return true;
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/**
 * For routes that fetch from LeetCode, Codeforces and the other platforms: one visitor can't
 * use us to hammer those sites (and get our server rate-limited for everyone).
 * Returns a 429 response when the caller is over the limit, otherwise null.
 */
export function upstreamLimit(req: NextRequest, bucket: string, max = 30, windowMs = 60_000): Response | null {
  if (allow(`${bucket}:${clientIp(req)}`, max, windowMs)) return null;
  return Response.json(
    { error: "Too many requests. Wait a minute and try again." },
    { status: 429, headers: { "Retry-After": String(Math.ceil(windowMs / 1000)), "Cache-Control": "no-store" } },
  );
}
