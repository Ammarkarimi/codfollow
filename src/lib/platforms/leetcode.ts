import { dayKeyFromEpochSeconds, mergeCalendars } from "../dates";
import { getJson } from "../http";
import type { PlatformStats } from "../types";
import { PLATFORM_BY_ID } from "./meta";

const ENDPOINT = "https://leetcode.com/graphql";

const PROFILE_QUERY = `query profile($u: String!, $prevYear: Int!) {
  matchedUser(username: $u) {
    username
    profile { realName userAvatar ranking }
    submitStatsGlobal { acSubmissionNum { difficulty count } }
    cal: userCalendar { streak totalActiveDays submissionCalendar }
    prev: userCalendar(year: $prevYear) { submissionCalendar }
    tagProblemCounts {
      advanced { tagName problemsSolved }
      intermediate { tagName problemsSolved }
      fundamental { tagName problemsSolved }
    }
    badges { displayName icon }
  }
  userContestRanking(username: $u) { attendedContestsCount rating globalRanking topPercentage badge { name } }
  userContestRankingHistory(username: $u) { attended rating ranking contest { title startTime } }
}`;

interface LcResponse {
  data?: {
    matchedUser: null | {
      username: string;
      profile: { realName?: string; userAvatar?: string; ranking?: number };
      submitStatsGlobal: { acSubmissionNum: { difficulty: string; count: number }[] };
      cal: { streak: number; totalActiveDays: number; submissionCalendar: string } | null;
      prev: { submissionCalendar: string } | null;
      tagProblemCounts: Record<"advanced" | "intermediate" | "fundamental", { tagName: string; problemsSolved: number }[]>;
      badges: { displayName: string; icon: string }[];
    };
    userContestRanking: null | {
      attendedContestsCount: number;
      rating: number;
      globalRanking: number;
      topPercentage: number;
      badge: { name: string } | null;
    };
    userContestRankingHistory: null | { attended: boolean; rating: number; ranking: number; contest: { title: string; startTime: number } }[];
  };
  errors?: { message: string }[];
}

export async function leetcodeGraphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  return getJson<T>(ENDPOINT, {
    method: "POST",
    body: { query, variables },
    headers: { Referer: "https://leetcode.com", Origin: "https://leetcode.com" },
  });
}

function parseCalendar(raw?: string | null): Record<string, number> {
  if (!raw) return {};
  const out: Record<string, number> = {};
  try {
    for (const [ts, n] of Object.entries(JSON.parse(raw) as Record<string, number>)) {
      const k = dayKeyFromEpochSeconds(Number(ts));
      out[k] = (out[k] ?? 0) + n;
    }
  } catch {
    /* LeetCode occasionally returns an empty string */
  }
  return out;
}

export async function fetchLeetcode(handle: string): Promise<PlatformStats> {
  const prevYear = new Date().getUTCFullYear() - 1;
  const res = await leetcodeGraphql<LcResponse>(PROFILE_QUERY, { u: handle, prevYear });
  const u = res.data?.matchedUser;
  if (!u) throw new Error("LeetCode user not found");

  const ac = Object.fromEntries(u.submitStatsGlobal.acSubmissionNum.map((x) => [x.difficulty, x.count]));
  // The rolling calendar and last year's overlap: take the max per day rather than summing twice.
  const rolling = parseCalendar(u.cal?.submissionCalendar);
  const prev = parseCalendar(u.prev?.submissionCalendar);
  const calendar = mergeCalendars(prev);
  for (const [k, v] of Object.entries(rolling)) calendar[k] = Math.max(calendar[k] ?? 0, v);

  const topics: Record<string, number> = {};
  for (const group of Object.values(u.tagProblemCounts ?? {}))
    for (const t of group ?? []) if (t.problemsSolved > 0) topics[t.tagName] = t.problemsSolved;

  const history = (res.data?.userContestRankingHistory ?? []).filter((h) => h.attended);
  const contests = history.map((h) => ({
    platform: "leetcode" as const,
    name: h.contest.title,
    date: new Date(h.contest.startTime * 1000).toISOString(),
    rating: Math.round(h.rating),
    rank: h.ranking,
  }));
  const cr = res.data?.userContestRanking;

  return {
    platform: "leetcode",
    handle: u.username,
    profileUrl: PLATFORM_BY_ID.leetcode.profileUrl(u.username),
    ok: true,
    displayName: u.profile.realName || u.username,
    avatar: u.profile.userAvatar,
    solved: ac.All ?? 0,
    difficulty: { easy: ac.Easy ?? 0, medium: ac.Medium ?? 0, hard: ac.Hard ?? 0 },
    rating: cr && cr.attendedContestsCount > 0
      ? {
          current: Math.round(cr.rating),
          max: Math.round(Math.max(cr.rating, ...contests.map((c) => c.rating))),
          title: cr.badge?.name,
          globalRank: cr.globalRanking,
          topPercent: cr.topPercentage,
        }
      : undefined,
    contests,
    calendar,
    topics,
    badges: (u.badges ?? []).map((b) => ({
      name: b.displayName,
      icon: b.icon?.startsWith("http") ? b.icon : `https://leetcode.com${b.icon}`,
    })),
    extras: { siteRanking: u.profile.ranking ?? 0, lcStreak: u.cal?.streak ?? 0 },
    fetchedAt: new Date().toISOString(),
  };
}

export interface LeetcodeQuestion {
  id: string;
  title: string;
  slug: string;
  difficulty: "Easy" | "Medium" | "Hard";
  tags: string[];
}

export async function fetchLeetcodeQuestion(slug: string): Promise<LeetcodeQuestion | null> {
  const res = await leetcodeGraphql<{
    data?: { question: null | { questionFrontendId: string; title: string; titleSlug: string; difficulty: LeetcodeQuestion["difficulty"]; topicTags: { name: string }[] } };
  }>(
    `query q($s: String!) { question(titleSlug: $s) { questionFrontendId title titleSlug difficulty topicTags { name } } }`,
    { s: slug },
  );
  const q = res.data?.question;
  if (!q) return null;
  return { id: q.questionFrontendId, title: q.title, slug: q.titleSlug, difficulty: q.difficulty, tags: q.topicTags.map((t) => t.name) };
}
