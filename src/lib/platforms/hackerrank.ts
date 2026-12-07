import { getJson } from "../http";
import type { PlatformStats } from "../types";
import { PLATFORM_BY_ID } from "./meta";

interface HrBadge {
  badge_name: string;
  stars: number;
  solved: number;
  total_challenges?: number;
}

export async function fetchHackerrank(handle: string): Promise<PlatformStats> {
  const base = `https://www.hackerrank.com/rest/hackers/${encodeURIComponent(handle)}`;
  const [profile, badges, history] = await Promise.all([
    getJson<{ model?: { username: string; name?: string; avatar?: string; country?: string } }>(
      `https://www.hackerrank.com/rest/contests/master/hackers/${encodeURIComponent(handle)}/profile`,
    ).catch((e) => {
      if (String(e.message).startsWith("404")) throw new Error("HackerRank user not found");
      throw e;
    }),
    getJson<{ models?: HrBadge[] }>(`${base}/badges`).catch(() => ({ models: [] as HrBadge[] })),
    getJson<Record<string, number>>(`${base}/submission_histories`).catch(() => ({}) as Record<string, number>),
  ]);
  if (!profile.model) throw new Error("HackerRank user not found");

  const list = badges.models ?? [];
  const calendar: Record<string, number> = {};
  for (const [k, v] of Object.entries(history)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v > 0) calendar[k] = v;

  return {
    platform: "hackerrank",
    handle: profile.model.username,
    profileUrl: PLATFORM_BY_ID.hackerrank.profileUrl(profile.model.username),
    ok: true,
    displayName: profile.model.name || profile.model.username,
    avatar: profile.model.avatar,
    solved: list.reduce((s, b) => s + (b.solved ?? 0), 0),
    contests: [],
    calendar,
    topics: Object.fromEntries(list.filter((b) => b.solved > 0).map((b) => [b.badge_name, b.solved])),
    badges: list.filter((b) => b.stars > 0).map((b) => ({ name: b.badge_name, detail: `${b.stars}★ · ${b.solved} solved` })),
    fetchedAt: new Date().toISOString(),
  };
}
