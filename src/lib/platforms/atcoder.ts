import { dayKeyFromEpochSeconds } from "../dates";
import { getJson, sleep } from "../http";
import type { PlatformStats } from "../types";
import { PLATFORM_BY_ID } from "./meta";

interface AcHistory {
  IsRated: boolean;
  Place: number;
  NewRating: number;
  ContestName: string;
  EndTime: string;
}

interface KenkooooSubmission {
  epoch_second: number;
  problem_id: string;
  result: string;
  point: number;
}

export function atcoderTitle(rating: number): string {
  const tiers: [number, string][] = [
    [2800, "Red"], [2400, "Orange"], [2000, "Yellow"], [1600, "Blue"], [1200, "Cyan"], [800, "Green"], [400, "Brown"],
  ];
  return tiers.find(([min]) => rating >= min)?.[1] ?? "Gray";
}

export async function fetchAtcoder(handle: string): Promise<PlatformStats> {
  const history = await getJson<AcHistory[]>(`https://atcoder.jp/users/${encodeURIComponent(handle)}/history/json`).catch((e) => {
    if (String(e.message).startsWith("404")) throw new Error("AtCoder user not found");
    throw e;
  });
  const rated = history.filter((h) => h.IsRated);
  const rank = await getJson<{ count: number; rank: number }>(
    `https://kenkoooo.com/atcoder/atcoder-api/v3/user/ac_rank?user=${encodeURIComponent(handle)}`,
  ).catch(() => ({ count: 0, rank: 0 }));
  if (history.length === 0 && rank.count === 0) throw new Error("AtCoder user not found or has no activity");

  // Last year's submissions for the heatmap. AtCoder Problems asks clients to space requests out.
  const calendar: Record<string, number> = {};
  const accepted = new Set<string>();
  let from = Math.floor(Date.now() / 1000) - 365 * 86400;
  for (let page = 0; page < 3; page++) {
    const subs = await getJson<KenkooooSubmission[]>(
      `https://kenkoooo.com/atcoder/atcoder-api/v3/user/submissions?user=${encodeURIComponent(handle)}&from_second=${from}`,
    ).catch(() => [] as KenkooooSubmission[]);
    for (const s of subs) {
      const k = dayKeyFromEpochSeconds(s.epoch_second);
      calendar[k] = (calendar[k] ?? 0) + 1;
      if (s.result === "AC") accepted.add(s.problem_id);
    }
    if (subs.length < 500) break;
    from = subs[subs.length - 1].epoch_second + 1;
    await sleep(1000);
  }

  const current = rated.at(-1)?.NewRating;
  const max = rated.length ? Math.max(...rated.map((h) => h.NewRating)) : undefined;
  return {
    platform: "atcoder",
    handle,
    profileUrl: PLATFORM_BY_ID.atcoder.profileUrl(handle),
    ok: true,
    displayName: handle,
    solved: rank.count,
    rating: current !== undefined ? { current, max: max ?? current, title: atcoderTitle(current) } : undefined,
    contests: rated.map((h) => ({
      platform: "atcoder",
      name: h.ContestName,
      date: new Date(h.EndTime).toISOString(),
      rating: h.NewRating,
      rank: h.Place,
    })),
    calendar,
    topics: {},
    badges: rank.rank ? [{ name: `AC rank #${rank.rank.toLocaleString("en-US")}`, detail: "AtCoder Problems accepted-count ranking" }] : [],
    extras: { acRank: rank.rank, acceptedLastYear: accepted.size },
    fetchedAt: new Date().toISOString(),
  };
}
