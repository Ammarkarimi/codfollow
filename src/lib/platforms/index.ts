import { cached, HttpError } from "../http";
import type { Handles, PlatformId, PlatformStats } from "../types";
import { fetchAtcoder } from "./atcoder";
import { fetchCodechef } from "./codechef";
import { fetchCodeforces } from "./codeforces";
import { fetchGfg } from "./gfg";
import { fetchGithub } from "./github";
import { fetchHackerrank } from "./hackerrank";
import { fetchLeetcode } from "./leetcode";
import { PLATFORM_BY_ID, PLATFORMS } from "./meta";

const FETCHERS: Record<PlatformId, (h: string) => Promise<PlatformStats>> = {
  codeforces: fetchCodeforces,
  leetcode: fetchLeetcode,
  gfg: fetchGfg,
  codechef: fetchCodechef,
  atcoder: fetchAtcoder,
  hackerrank: fetchHackerrank,
  github: fetchGithub,
};

/** Stats are re-fetched for every viewer after 10 minutes: no owner log-in needed to keep a profile fresh. */
export const STATS_TTL_MS = 10 * 60_000;

export function emptyStats(platform: PlatformId, handle: string, error: string): PlatformStats {
  return {
    platform,
    handle,
    profileUrl: PLATFORM_BY_ID[platform].profileUrl(handle),
    ok: false,
    error,
    solved: 0,
    contests: [],
    calendar: {},
    topics: {},
    badges: [],
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchPlatform(platform: PlatformId, handle: string): Promise<PlatformStats> {
  try {
    return await cached(`stats:${platform}:${handle.toLowerCase()}`, STATS_TTL_MS, () => FETCHERS[platform](handle));
  } catch (e) {
    const name = PLATFORM_BY_ID[platform].name;
    let msg = (e as Error).message;
    if ((e as Error).name === "TimeoutError") msg = `${name} took too long to respond. Try refreshing.`;
    else if (e instanceof HttpError && (e.status === 429 || e.status === 403)) msg = `${name} is rate-limiting requests right now. Try again in a minute.`;
    else if (e instanceof HttpError && e.status >= 500) msg = `${name} is having problems (${e.status}). Try again later.`;
    return emptyStats(platform, handle, msg);
  }
}

/** One platform failing (a site is down, a handle is mistyped) never takes the whole profile down. */
export async function fetchAll(handles: Handles): Promise<PlatformStats[]> {
  const jobs = PLATFORMS.filter((p) => handles[p.id]).map((p) => fetchPlatform(p.id, handles[p.id]!));
  return Promise.all(jobs);
}
