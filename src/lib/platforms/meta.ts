import type { PlatformId, PlatformKind } from "../types";

export interface PlatformMeta {
  id: PlatformId;
  name: string;
  /** Short key used in share links: /p?cf=tourist&lc=... */
  key: string;
  kind: PlatformKind;
  /** CSS variable holding the platform's categorical colour (light/dark aware). */
  colorVar: string;
  profileUrl: (handle: string) => string;
  placeholder: string;
}

/**
 * Order matters: it is the fixed categorical slot order, so colours stay with the
 * platform wherever it appears and adjacent platforms remain colour-blind distinguishable.
 */
export const PLATFORMS: PlatformMeta[] = [
  { id: "codeforces", name: "Codeforces", key: "cf", kind: "cp", colorVar: "--series-1", profileUrl: (h) => `https://codeforces.com/profile/${h}`, placeholder: "tourist" },
  { id: "leetcode", name: "LeetCode", key: "lc", kind: "dsa", colorVar: "--series-2", profileUrl: (h) => `https://leetcode.com/u/${h}/`, placeholder: "lee215" },
  { id: "gfg", name: "GeeksforGeeks", key: "gfg", kind: "dsa", colorVar: "--series-3", profileUrl: (h) => `https://www.geeksforgeeks.org/user/${h}/`, placeholder: "your-gfg-handle" },
  { id: "codechef", name: "CodeChef", key: "cc", kind: "cp", colorVar: "--series-4", profileUrl: (h) => `https://www.codechef.com/users/${h}`, placeholder: "gennady.korotkevich" },
  { id: "atcoder", name: "AtCoder", key: "ac", kind: "cp", colorVar: "--series-5", profileUrl: (h) => `https://atcoder.jp/users/${h}`, placeholder: "tourist" },
  { id: "hackerrank", name: "HackerRank", key: "hr", kind: "dsa", colorVar: "--series-6", profileUrl: (h) => `https://www.hackerrank.com/profile/${h}`, placeholder: "shashank21j" },
  { id: "github", name: "GitHub", key: "gh", kind: "dev", colorVar: "--series-7", profileUrl: (h) => `https://github.com/${h}`, placeholder: "torvalds" },
];

export const PLATFORM_BY_ID = Object.fromEntries(PLATFORMS.map((p) => [p.id, p])) as Record<PlatformId, PlatformMeta>;
export const PLATFORM_BY_KEY = Object.fromEntries(PLATFORMS.map((p) => [p.key, p])) as Record<string, PlatformMeta>;

export const platformColor = (id: PlatformId) => `var(${PLATFORM_BY_ID[id].colorVar})`;

/** Handles are user input that ends up in URLs and scraping requests: keep them boring. */
export function sanitizeHandle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let h = raw.trim();
  // Accept pasted profile URLs: take the last non-empty path segment.
  if (/^https?:\/\//i.test(h)) {
    try {
      const parts = new URL(h).pathname.split("/").filter(Boolean);
      h = parts[parts.length - 1] ?? "";
    } catch {
      return null;
    }
  }
  h = h.replace(/^@/, "");
  return /^[A-Za-z0-9_.\-]{1,40}$/.test(h) ? h : null;
}
