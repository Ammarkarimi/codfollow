/**
 * "Problem of the day" picks. Pure and deterministic: the same UTC date (and rating band)
 * always gives the same problem, on the server and in tests, with no stored state.
 *
 * Picks use rendezvous hashing (highest score for hash(date, item) wins) rather than
 * `index % length`, so when a catalog grows during the day the pick rarely changes.
 */

export interface LeetcodeDaily {
  date: string; // YYYY-MM-DD (LeetCode days roll over at UTC midnight)
  title: string;
  slug: string;
  url: string;
  difficulty: "Easy" | "Medium" | "Hard" | string;
  tags: string[];
}

export interface CfCandidate {
  contestId: number;
  index: string;
  name: string;
  rating: number;
  tags: string[];
  solvedCount: number;
}

export interface CfDaily {
  key: string; // e.g. "1950C"
  name: string;
  url: string;
  rating: number;
  tags: string[];
  solvedCount: number;
}

export interface ArenaDaily {
  slug: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  tags: string[];
  url: string; // in-app path, /arena/<slug>
}

export interface DailyPayload {
  date: string;
  /** ISO time of the next UTC midnight, when every pick changes. */
  resetsAt: string;
  leetcode: LeetcodeDaily | null;
  codeforces: CfDaily | null;
  arena: ArenaDaily | null;
  /** Rating band the Codeforces pick was drawn from. */
  rating: number;
  errors: Partial<Record<"leetcode" | "codeforces" | "arena", string>>;
}

export const utcDayKey = (now: Date = new Date()) => now.toISOString().slice(0, 10);

export function nextUtcMidnight(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

export const secondsUntilUtcMidnight = (now: Date = new Date()) =>
  Math.max(1, Math.ceil((nextUtcMidnight(now).getTime() - now.getTime()) / 1000));

/** FNV-1a with a murmur3 finaliser: fast, stable across runtimes, well spread for short keys. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Deterministic pick for a date: the item with the highest hash(seed|key) wins. */
export function pickOfTheDay<T>(items: readonly T[], seed: string, keyOf: (t: T) => string): T | null {
  let best: T | null = null;
  let bestScore = -1;
  let bestKey = "";
  for (const it of items) {
    const k = keyOf(it);
    const score = hash32(`${seed}|${k}`);
    // Tie-break on the key so the result never depends on input order.
    if (score > bestScore || (score === bestScore && k < bestKey)) {
      best = it;
      bestScore = score;
      bestKey = k;
    }
  }
  return best;
}

/** Codeforces ratings come in steps of 100 between 800 and 3500. */
export function cfBand(rating: number | undefined | null): number {
  const r = Number.isFinite(rating) && rating! > 0 ? rating! : 1200;
  return Math.min(3500, Math.max(800, Math.round(r / 100) * 100));
}

/** Minimum number of solvers for a problem to count as well tested at a given rating. */
const popularityFloor = (rating: number) => (rating < 1900 ? 500 : rating < 2500 ? 100 : 15);

export function pickCodeforcesOfTheDay(problems: readonly CfCandidate[], rating: number, date: string): CfDaily | null {
  const band = cfBand(rating);
  const usable = problems.filter((p) => p.contestId && p.rating && !p.tags.includes("*special"));
  // Start at ±100 of the band; widen only if the pool is empty (e.g. very high ratings).
  for (const spread of [100, 200, 400]) {
    const pool = usable.filter((p) => Math.abs(p.rating - band) <= spread && p.solvedCount >= popularityFloor(p.rating));
    const pick = pickOfTheDay(pool, `cf|${date}|${band}`, (p) => `${p.contestId}${p.index}`);
    if (pick)
      return {
        key: `${pick.contestId}${pick.index}`,
        name: pick.name,
        url: `https://codeforces.com/problemset/problem/${pick.contestId}/${pick.index}`,
        rating: pick.rating,
        tags: pick.tags.filter((t) => !t.startsWith("*")),
        solvedCount: pick.solvedCount,
      };
  }
  return null;
}

export function pickArenaOfTheDay<T extends { slug: string; title: string; difficulty: "Easy" | "Medium" | "Hard"; tags: string[] }>(
  problems: readonly T[],
  date: string,
): ArenaDaily | null {
  const pick = pickOfTheDay(problems, `arena|${date}`, (p) => p.slug);
  return pick ? { slug: pick.slug, title: pick.title, difficulty: pick.difficulty, tags: pick.tags, url: `/arena/${pick.slug}` } : null;
}

/** Parses LeetCode's `activeDailyCodingChallengeQuestion` response. */
export function parseLeetcodeDaily(json: unknown): LeetcodeDaily | null {
  const q = (json as {
    data?: {
      activeDailyCodingChallengeQuestion?: {
        date?: string;
        link?: string;
        question?: { title?: string; titleSlug?: string; difficulty?: string; topicTags?: { name: string }[] };
      } | null;
    };
  })?.data?.activeDailyCodingChallengeQuestion;
  const slug = q?.question?.titleSlug;
  if (!q || !slug || !q.question?.title) return null;
  return {
    date: q.date ?? "",
    title: q.question.title,
    slug,
    url: `https://leetcode.com/problems/${slug}/`,
    difficulty: q.question.difficulty ?? "",
    tags: (q.question.topicTags ?? []).map((t) => t.name),
  };
}
