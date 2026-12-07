import { padDay } from "../dates";
import { getJson } from "../http";
import type { PlatformStats } from "../types";
import { PLATFORM_BY_ID } from "./meta";

interface GfgInfo {
  message: string;
  data?: {
    name?: string;
    profile_image_url?: string;
    institute_name?: string | null;
    score?: number;
    monthly_score?: number;
    total_problems_solved?: number;
    institute_rank?: string | number;
    pod_solved_longest_streak?: number;
    pod_solved_current_streak?: number;
  };
}

interface GfgSubmissions {
  status: string;
  result: Record<string, Record<string, unknown>> | Record<string, number>;
  count: number;
}

const SUBMISSIONS = "https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/";

export async function fetchGfg(handle: string): Promise<PlatformStats> {
  const info = await getJson<GfgInfo>(
    `https://authapi.geeksforgeeks.org/api-get/user-profile-info/?handle=${encodeURIComponent(handle)}`,
  ).catch((e) => {
    if (/^(400|404)\b/.test(String(e.message))) throw new Error("GeeksforGeeks user not found");
    throw e;
  });
  if (!info.data) throw new Error("GeeksforGeeks user not found");

  const year = new Date().getUTCFullYear();
  const [byDifficulty, thisYear, lastYear] = await Promise.all([
    getJson<GfgSubmissions>(SUBMISSIONS, { method: "POST", body: { handle, requestType: "", year: "", month: "" } }).catch(() => null),
    getJson<GfgSubmissions>(SUBMISSIONS, { method: "POST", body: { handle, requestType: "getYearwiseUserSubmissions", year: String(year), month: "" } }).catch(() => null),
    getJson<GfgSubmissions>(SUBMISSIONS, { method: "POST", body: { handle, requestType: "getYearwiseUserSubmissions", year: String(year - 1), month: "" } }).catch(() => null),
  ]);

  const groups = (byDifficulty?.result ?? {}) as Record<string, Record<string, unknown>>;
  const size = (k: string) => Object.keys(groups[k] ?? {}).length;
  const difficulty = { easy: size("School") + size("Basic") + size("Easy"), medium: size("Medium"), hard: size("Hard") };

  const calendar: Record<string, number> = {};
  for (const res of [thisYear, lastYear]) {
    for (const [d, n] of Object.entries((res?.result ?? {}) as Record<string, number>)) {
      const k = padDay(d);
      if (k && typeof n === "number" && n > 0) calendar[k] = (calendar[k] ?? 0) + n;
    }
  }

  const d = info.data;
  const solved = d.total_problems_solved ?? difficulty.easy + difficulty.medium + difficulty.hard;
  return {
    platform: "gfg",
    handle,
    profileUrl: PLATFORM_BY_ID.gfg.profileUrl(handle),
    ok: true,
    displayName: d.name || handle,
    avatar: d.profile_image_url,
    solved,
    difficulty: difficulty.easy + difficulty.medium + difficulty.hard > 0 ? difficulty : undefined,
    contests: [],
    calendar,
    topics: {},
    badges: d.pod_solved_longest_streak ? [{ name: `POTD streak ${d.pod_solved_longest_streak}`, detail: "longest problem-of-the-day streak" }] : [],
    extras: { codingScore: d.score ?? 0, monthlyScore: d.monthly_score ?? 0, instituteRank: Number(d.institute_rank) || 0 },
    fetchedAt: new Date().toISOString(),
  };
}
