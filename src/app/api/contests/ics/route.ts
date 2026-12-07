import { type NextRequest } from "next/server";
import { getUpcomingContests, toIcs } from "@/lib/contests";
import { PLATFORM_BY_KEY } from "@/lib/platforms/meta";

/**
 * Subscribable calendar feed: /api/contests/ics?p=cf,lc&remind=30
 * Calendar apps poll this URL, so contests appear without the user ever opening CodFollow.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const wanted = new Set(
    (sp.get("p") ?? "").split(",").map((k) => PLATFORM_BY_KEY[k.trim()]?.id).filter(Boolean),
  );
  const remind = Math.min(Math.max(Number(sp.get("remind") ?? 0) || 0, 0), 1440);
  const feed = await getUpcomingContests();
  const contests = wanted.size ? feed.contests.filter((c) => wanted.has(c.platform)) : feed.contests;
  return new Response(toIcs(contests, { reminderMinutes: remind || undefined }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="codfollow-contests.ics"',
      "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=21600",
    },
  });
}
