import type { PlatformId } from "./types";

type Anchor = [rating: number, strength: number];

/**
 * Piecewise-linear map from a platform rating to a 0–1 "strength", anchored on each site's
 * published title thresholds. Lets a 1900 on Codeforces and a 2150 on LeetCode be compared.
 */
const ANCHORS: Partial<Record<PlatformId, Anchor[]>> = {
  codeforces: [[0, 0], [800, 0.05], [1200, 0.3], [1400, 0.45], [1600, 0.6], [1900, 0.75], [2100, 0.85], [2400, 0.93], [3000, 1]],
  leetcode: [[0, 0], [1400, 0.1], [1600, 0.35], [1850, 0.6], [2150, 0.82], [2500, 0.95], [3000, 1]],
  codechef: [[0, 0], [1400, 0.15], [1600, 0.35], [1800, 0.55], [2000, 0.72], [2200, 0.85], [2500, 0.95], [3000, 1]],
  atcoder: [[0, 0], [400, 0.15], [800, 0.4], [1200, 0.6], [1600, 0.75], [2000, 0.86], [2400, 0.94], [2800, 1]],
};

export function ratingStrength(platform: PlatformId, rating: number): number {
  const a = ANCHORS[platform];
  if (!a) return 0;
  if (rating <= a[0][0]) return a[0][1];
  for (let i = 1; i < a.length; i++) {
    const [r1, s1] = a[i];
    const [r0, s0] = a[i - 1];
    if (rating <= r1) return s0 + ((rating - r0) / (r1 - r0)) * (s1 - s0);
  }
  return 1;
}

/** Next title on each ladder, so the dashboard can say "+87 to Specialist". */
const LADDERS: Partial<Record<PlatformId, [number, string][]>> = {
  codeforces: [[1200, "Pupil"], [1400, "Specialist"], [1600, "Expert"], [1900, "Candidate Master"], [2100, "Master"], [2300, "International Master"], [2400, "Grandmaster"], [2600, "International Grandmaster"], [3000, "Legendary Grandmaster"]],
  leetcode: [[1850, "Knight (≈ top 25%)"], [2150, "Guardian (≈ top 5%)"]],
  codechef: [[1400, "2★"], [1600, "3★"], [1800, "4★"], [2000, "5★"], [2200, "6★"], [2500, "7★"]],
  atcoder: [[400, "Brown"], [800, "Green"], [1200, "Cyan"], [1600, "Blue"], [2000, "Yellow"], [2400, "Orange"], [2800, "Red"]],
};

export function nextTier(platform: PlatformId, rating: number): { title: string; at: number; gap: number } | null {
  const ladder = LADDERS[platform];
  const next = ladder?.find(([at]) => at > rating);
  return next ? { title: next[1], at: next[0], gap: next[0] - rating } : null;
}

export function codeforcesTitle(rating: number): string {
  const t = [...(LADDERS.codeforces ?? [])].reverse().find(([at]) => rating >= at);
  return t?.[1] ?? "Newbie";
}
