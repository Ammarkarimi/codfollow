import { cached, getJson, getText } from "./http";
import { leetcodeGraphql } from "./platforms/leetcode";
import type { UpcomingContest } from "./ics";
import type { PlatformId } from "./types";

export type { UpcomingContest } from "./ics";
export { toIcs, googleCalendarUrl } from "./ics";

async function codeforces(): Promise<UpcomingContest[]> {
  const res = await getJson<{ status: string; result: { id: number; name: string; phase: string; startTimeSeconds?: number; durationSeconds: number }[] }>(
    "https://codeforces.com/api/contest.list?gym=false",
  );
  return res.result
    .filter((c) => (c.phase === "BEFORE" || c.phase === "CODING") && c.startTimeSeconds)
    .map((c) => ({
      id: `cf-${c.id}`,
      platform: "codeforces",
      name: c.name,
      url: `https://codeforces.com/contests/${c.id}`,
      start: new Date(c.startTimeSeconds! * 1000).toISOString(),
      durationSec: c.durationSeconds,
    }));
}

async function leetcode(): Promise<UpcomingContest[]> {
  const res = await leetcodeGraphql<{ data?: { upcomingContests: { title: string; titleSlug: string; startTime: number; duration: number }[] } }>(
    "{ upcomingContests { title titleSlug startTime duration } }",
    {},
  );
  return (res.data?.upcomingContests ?? []).map((c) => ({
    id: `lc-${c.titleSlug}`,
    platform: "leetcode",
    name: c.title,
    url: `https://leetcode.com/contest/${c.titleSlug}`,
    start: new Date(c.startTime * 1000).toISOString(),
    durationSec: c.duration,
  }));
}

async function codechef(): Promise<UpcomingContest[]> {
  const res = await getJson<{
    present_contests?: { contest_code: string; contest_name: string; contest_start_date_iso: string; contest_duration: string }[];
    future_contests?: { contest_code: string; contest_name: string; contest_start_date_iso: string; contest_duration: string }[];
  }>("https://www.codechef.com/api/list/contests/all?sort_by=START&sorting_order=asc&offset=0&mode=all");
  return [...(res.present_contests ?? []), ...(res.future_contests ?? [])].map((c) => ({
    id: `cc-${c.contest_code}`,
    platform: "codechef",
    name: c.contest_name,
    url: `https://www.codechef.com/${c.contest_code}`,
    start: new Date(c.contest_start_date_iso).toISOString(),
    durationSec: Number(c.contest_duration) * 60,
  }));
}

export function parseAtcoderUpcoming(html: string): UpcomingContest[] {
  const section = /id="contest-table-upcoming"([\s\S]*?)<\/table>/.exec(html)?.[1] ?? "";
  const out: UpcomingContest[] = [];
  for (const row of section.split("<tr>").slice(1)) {
    const time = /<time[^>]*>([^<]+)<\/time>/.exec(row)?.[1];
    const link = /<a href="\/contests\/([^"]+)">([^<]+)<\/a>/.exec(row);
    const dur = /<td class="text-center">(\d+):(\d{2})<\/td>/.exec(row);
    if (!time || !link) continue;
    // "2026-12-12 21:00:00+0900" -> ISO
    const iso = time.trim().replace(" ", "T").replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
    out.push({
      id: `ac-${link[1]}`,
      platform: "atcoder",
      name: link[2].trim(),
      url: `https://atcoder.jp/contests/${link[1]}`,
      start: new Date(iso).toISOString(),
      durationSec: dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 : 0,
    });
  }
  return out;
}

async function atcoder(): Promise<UpcomingContest[]> {
  return parseAtcoderUpcoming(await getText("https://atcoder.jp/contests/?lang=en", { headers: { Accept: "text/html" } }));
}

const SOURCES: [PlatformId, () => Promise<UpcomingContest[]>][] = [
  ["codeforces", codeforces],
  ["leetcode", leetcode],
  ["codechef", codechef],
  ["atcoder", atcoder],
];

export interface ContestFeed {
  contests: UpcomingContest[];
  failed: PlatformId[];
  fetchedAt: string;
}

export async function getUpcomingContests(): Promise<ContestFeed> {
  return cached("contests:upcoming", 30 * 60_000, async () => {
    const results = await Promise.allSettled(SOURCES.map(([, f]) => f()));
    const failed: PlatformId[] = [];
    const contests: UpcomingContest[] = [];
    results.forEach((r, i) => (r.status === "fulfilled" ? contests.push(...r.value) : failed.push(SOURCES[i][0])));
    const now = Date.now();
    return {
      contests: contests
        .filter((c) => new Date(c.start).getTime() + c.durationSec * 1000 > now)
        .sort((a, b) => a.start.localeCompare(b.start)),
      failed,
      fetchedAt: new Date().toISOString(),
    };
  });
}
