import type { PlatformId } from "./types";

export interface ParsedQuestionUrl {
  platform: PlatformId | "other";
  url: string;
  /** Stable id used to de-duplicate, e.g. "leetcode:two-sum". */
  key: string;
  slug: string;
  guessTitle: string;
}

const titleFromSlug = (s: string) =>
  s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();

export function parseQuestionUrl(raw: string): ParsedQuestionUrl | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);

  const isHost = (domain: string) => host === domain || host.endsWith(`.${domain}`);

  if (isHost("leetcode.com") || isHost("leetcode.cn")) {
    const i = parts.indexOf("problems");
    const slug = i >= 0 ? parts[i + 1] : undefined;
    if (!slug) return null;
    return { platform: "leetcode", url: `https://leetcode.com/problems/${slug}/`, key: `leetcode:${slug}`, slug, guessTitle: titleFromSlug(slug) };
  }
  if (host === "codeforces.com") {
    // /problemset/problem/1234/A  or  /contest/1234/problem/A
    let contest: string | undefined;
    let index: string | undefined;
    if (parts[0] === "problemset" && parts[1] === "problem") [contest, index] = [parts[2], parts[3]];
    else if ((parts[0] === "contest" || parts[0] === "gym") && parts[2] === "problem") [contest, index] = [parts[1], parts[3]];
    if (!contest || !index) return null;
    const slug = `${contest}${index.toUpperCase()}`;
    return { platform: "codeforces", url: `https://codeforces.com/problemset/problem/${contest}/${index.toUpperCase()}`, key: `codeforces:${slug}`, slug, guessTitle: `CF ${slug}` };
  }
  if (host === "atcoder.jp") {
    const i = parts.indexOf("tasks");
    const slug = i >= 0 ? parts[i + 1] : undefined;
    if (!slug) return null;
    return { platform: "atcoder", url: u.origin + u.pathname, key: `atcoder:${slug}`, slug, guessTitle: slug.toUpperCase().replace("_", " ") };
  }
  if (host === "codechef.com") {
    const slug = parts[parts.length - 1];
    if (!slug) return null;
    return { platform: "codechef", url: `https://www.codechef.com/problems/${slug}`, key: `codechef:${slug}`, slug, guessTitle: slug };
  }
  if (isHost("geeksforgeeks.org")) {
    const i = parts.indexOf("problems");
    const slug = i >= 0 ? parts[i + 1] : parts[parts.length - 1];
    if (!slug) return null;
    return { platform: "gfg", url: u.origin + u.pathname, key: `gfg:${slug}`, slug, guessTitle: titleFromSlug(slug.replace(/\d+$/, "")) };
  }
  if (host === "hackerrank.com") {
    const i = parts.indexOf("challenges");
    const slug = i >= 0 ? parts[i + 1] : parts[parts.length - 1];
    if (!slug) return null;
    return { platform: "hackerrank", url: `https://www.hackerrank.com/challenges/${slug}/problem`, key: `hackerrank:${slug}`, slug, guessTitle: titleFromSlug(slug) };
  }
  const slug = parts[parts.length - 1] ?? host;
  return { platform: "other", url: u.href, key: `other:${u.href}`, slug, guessTitle: titleFromSlug(slug) || host };
}
