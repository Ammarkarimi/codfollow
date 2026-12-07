import { padDay } from "../dates";
import { getText } from "../http";
import type { PlatformStats } from "../types";
import { PLATFORM_BY_ID } from "./meta";

interface CcRating {
  code: string;
  rating: string;
  rank: string;
  name: string;
  end_date: string;
}

const num = (s?: string | null) => (s ? Number(s.replace(/[^\d]/g, "")) : NaN);

/** CodeChef has no public profile API, so we read the server-rendered profile page. */
export function parseCodechefProfile(html: string, handle: string): PlatformStats {
  const current = num(/<div class="rating-number">\s*([\d,]+)/.exec(html)?.[1]);
  const solvedMatch = /Total Problems Solved:\s*(\d+)/.exec(html);
  if (Number.isNaN(current) && !solvedMatch) throw new Error("CodeChef user not found");

  const highest = num(/Highest Rating\s*(\d+)/.exec(html)?.[1]);
  const starBlock = /<div class="rating-star">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "";
  const stars = (starBlock.match(/&#9733;|★/g) ?? []).length;
  const globalRank = num(/class='global-rank'>(\d+)</.exec(html)?.[1]);
  const name = /<h1 class="h2-style">([^<]+)</.exec(html)?.[1]?.trim();

  let ratings: CcRating[] = [];
  const ratingJson = /var all_rating = (\[[\s\S]*?\]);/.exec(html)?.[1];
  if (ratingJson) {
    try {
      ratings = JSON.parse(ratingJson);
    } catch {
      ratings = [];
    }
  }

  const calendar: Record<string, number> = {};
  const dailyJson = /userDailySubmissionsStats = (\[[\s\S]*?\]);/.exec(html)?.[1];
  if (dailyJson) {
    try {
      for (const d of JSON.parse(dailyJson) as { date: string; value: number }[]) {
        const k = padDay(d.date);
        if (k && d.value > 0) calendar[k] = (calendar[k] ?? 0) + d.value;
      }
    } catch {
      /* ignore malformed heatmap */
    }
  }

  const contests = ratings.map((r) => ({
    platform: "codechef" as const,
    name: r.name,
    // CodeChef reports times in IST.
    date: new Date(`${r.end_date.replace(" ", "T")}+05:30`).toISOString(),
    rating: Number(r.rating),
    rank: Number(r.rank) || undefined,
  }));

  const cur = Number.isNaN(current) ? undefined : current;
  return {
    platform: "codechef",
    handle,
    profileUrl: PLATFORM_BY_ID.codechef.profileUrl(handle),
    ok: true,
    displayName: name || handle,
    solved: solvedMatch ? Number(solvedMatch[1]) : 0,
    rating: cur !== undefined && contests.length > 0
      ? {
          current: cur,
          max: Number.isNaN(highest) || highest === 0 ? Math.max(cur, ...contests.map((c) => c.rating)) : highest,
          title: stars ? `${stars}★` : undefined,
          globalRank: Number.isNaN(globalRank) ? undefined : globalRank,
        }
      : undefined,
    contests,
    calendar,
    topics: {},
    badges: stars ? [{ name: `${stars}★ CodeChef`, detail: `highest rating ${highest}` }] : [],
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchCodechef(handle: string): Promise<PlatformStats> {
  const html = await getText(`https://www.codechef.com/users/${encodeURIComponent(handle)}`, {
    headers: { Accept: "text/html" },
  });
  return parseCodechefProfile(html, handle);
}
