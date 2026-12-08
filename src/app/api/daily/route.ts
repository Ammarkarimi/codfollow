import { NextResponse, type NextRequest } from "next/server";
import * as arenaCatalog from "@/lib/arena/catalog";
import {
  cfBand,
  nextUtcMidnight,
  parseLeetcodeDaily,
  pickArenaOfTheDay,
  pickCodeforcesOfTheDay,
  secondsUntilUtcMidnight,
  utcDayKey,
  type ArenaDaily,
  type CfCandidate,
  type DailyPayload,
  type LeetcodeDaily,
} from "@/lib/daily";
import { cached } from "@/lib/http";
import { cfCall, type CfProblem } from "@/lib/platforms/codeforces";
import { leetcodeGraphql } from "@/lib/platforms/leetcode";

export const maxDuration = 30;

const LC_QUERY = "{ activeDailyCodingChallengeQuestion { date link question { title titleSlug difficulty topicTags { name } } } }";

// LeetCode's daily changes at UTC midnight: keep it until then, but only briefly if LeetCode
// still serves yesterday's question just after the rollover.
let lcMemo: { value: LeetcodeDaily; until: number } | null = null;

async function leetcodeDaily(now: Date): Promise<LeetcodeDaily> {
  if (lcMemo && Date.now() < lcMemo.until) return lcMemo.value;
  const value = await cached("daily:leetcode", 60_000, async () => parseLeetcodeDaily(await leetcodeGraphql<unknown>(LC_QUERY, {})));
  if (!value) throw new Error("LeetCode did not return a daily challenge");
  lcMemo = { value, until: value.date === utcDayKey(now) ? nextUtcMidnight(now).getTime() : Date.now() + 5 * 60_000 };
  return value;
}

interface Problemset {
  problems: CfProblem[];
  problemStatistics: { contestId?: number; index: string; solvedCount: number }[];
}

/** Compact copy of the Codeforces problemset (rated problems only), refreshed every 6 hours. */
function cfProblemset(): Promise<CfCandidate[]> {
  return cached("daily:cf-problemset", 6 * 3600_000, async () => {
    const ps = await cfCall<Problemset>("problemset.problems", {});
    const solved = new Map(ps.problemStatistics.map((s) => [`${s.contestId}${s.index}`, s.solvedCount]));
    return ps.problems
      .filter((p) => p.contestId && p.rating)
      .map((p) => ({
        contestId: p.contestId!,
        index: p.index,
        name: p.name,
        rating: p.rating!,
        tags: p.tags,
        solvedCount: solved.get(`${p.contestId}${p.index}`) ?? 0,
      }));
  });
}

type SharedPick = (date: unknown) => { slug?: string; title?: string; difficulty?: string; tags?: string[] } | null | undefined;

/** Prefer the arena feature's own pick (so both pages agree); fall back to a local deterministic pick. */
function arenaDaily(date: string): ArenaDaily | null {
  const list = arenaCatalog.ARENA_PROBLEMS;
  if (!list.length) return null;
  const shared = (arenaCatalog as unknown as Record<string, unknown>).arenaProblemOfTheDay;
  if (typeof shared === "function") {
    try {
      const p = (shared as SharedPick)(new Date(`${date}T12:00:00Z`));
      const full = p?.slug ? list.find((x) => x.slug === p.slug) : undefined;
      if (full) return { slug: full.slug, title: full.title, difficulty: full.difficulty, tags: full.tags, url: `/arena/${full.slug}` };
    } catch {
      /* fall through to the local pick */
    }
  }
  return pickArenaOfTheDay(list, date);
}

export async function GET(req: NextRequest) {
  const now = new Date();
  const date = utcDayKey(now);
  const rawRating = Number(req.nextUrl.searchParams.get("rating"));
  const rating = cfBand(Number.isFinite(rawRating) && rawRating > 0 ? rawRating : 1200);
  const errors: DailyPayload["errors"] = {};

  const [lc, cf] = await Promise.allSettled([leetcodeDaily(now), cfProblemset()]);
  let codeforces: DailyPayload["codeforces"] = null;
  if (cf.status === "fulfilled") {
    codeforces = pickCodeforcesOfTheDay(cf.value, rating, date);
    if (!codeforces) errors.codeforces = "No well-tested Codeforces problem near that rating";
  } else errors.codeforces = "Codeforces is unavailable right now";
  if (lc.status === "rejected") errors.leetcode = "LeetCode is unavailable right now";

  let arena: ArenaDaily | null = null;
  try {
    arena = arenaDaily(date);
  } catch {
    errors.arena = "Arena catalog unavailable";
  }

  const body: DailyPayload = {
    date,
    resetsAt: nextUtcMidnight(now).toISOString(),
    leetcode: lc.status === "fulfilled" ? lc.value : null,
    codeforces,
    arena,
    rating,
    errors,
  };
  // Everything changes at UTC midnight; failed upstreams are retried sooner.
  const ttl = Object.keys(errors).length ? 120 : Math.min(secondsUntilUtcMidnight(now), 6 * 3600);
  return NextResponse.json(body, { headers: { "Cache-Control": `public, s-maxage=${ttl}, stale-while-revalidate=300` } });
}
