import { getJson, getText } from "../http";
import type { PlatformStats, Repo } from "../types";
import { PLATFORM_BY_ID } from "./meta";

function ghHeaders(): Record<string, string> {
  const h: Record<string, string> = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  // Optional: unauthenticated calls are limited to 60/hour per server IP.
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

/** Parse the public contribution graph fragment (github.com/users/:u/contributions). */
export function parseContributions(html: string): Record<string, number> {
  const idToDate = new Map<string, string>();
  for (const m of html.matchAll(/<td[^>]*?data-date="(\d{4}-\d{2}-\d{2})"[^>]*?id="([^"]+)"/g)) idToDate.set(m[2], m[1]);
  for (const m of html.matchAll(/<td[^>]*?id="([^"]+)"[^>]*?data-date="(\d{4}-\d{2}-\d{2})"/g)) idToDate.set(m[1], m[2]);
  const out: Record<string, number> = {};
  for (const m of html.matchAll(/<tool-tip[^>]*?for="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const date = idToDate.get(m[1]);
    const n = /^(\d+) contribution/.exec(m[2].trim());
    if (date && n) out[date] = Number(n[1]);
  }
  return out;
}

export async function fetchGithub(handle: string): Promise<PlatformStats> {
  const user = await getJson<{ login: string; name?: string; avatar_url?: string; public_repos: number; followers: number; bio?: string }>(
    `https://api.github.com/users/${encodeURIComponent(handle)}`,
    { headers: ghHeaders() },
  ).catch((e) => {
    if (String(e.message).startsWith("404")) throw new Error("GitHub user not found");
    throw e;
  });
  const [repos, contribHtml] = await Promise.all([
    getJson<{ name: string; html_url: string; description?: string; stargazers_count: number; forks_count: number; language?: string; fork: boolean }[]>(
      `https://api.github.com/users/${encodeURIComponent(user.login)}/repos?per_page=100&sort=pushed`,
      { headers: ghHeaders() },
    ).catch(() => []),
    getText(`https://github.com/users/${encodeURIComponent(user.login)}/contributions`, { headers: { Accept: "text/html" } }).catch(() => ""),
  ]);

  const own = repos.filter((r) => !r.fork);
  const languages: Record<string, number> = {};
  for (const r of own) if (r.language) languages[r.language] = (languages[r.language] ?? 0) + 1;
  const stars = own.reduce((s, r) => s + r.stargazers_count, 0);
  const top: Repo[] = [...own]
    .sort((a, b) => b.stargazers_count - a.stargazers_count || b.forks_count - a.forks_count)
    .slice(0, 6)
    .map((r) => ({ name: r.name, url: r.html_url, description: r.description ?? undefined, stars: r.stargazers_count, forks: r.forks_count, language: r.language ?? undefined }));
  const calendar = parseContributions(contribHtml);

  return {
    platform: "github",
    handle: user.login,
    profileUrl: PLATFORM_BY_ID.github.profileUrl(user.login),
    ok: true,
    displayName: user.name || user.login,
    avatar: user.avatar_url,
    solved: 0,
    contests: [],
    calendar,
    topics: languages,
    badges: [],
    repos: top,
    extras: {
      publicRepos: user.public_repos,
      followers: user.followers,
      stars,
      contributionsLastYear: Object.values(calendar).reduce((a, b) => a + b, 0),
    },
    fetchedAt: new Date().toISOString(),
  };
}
