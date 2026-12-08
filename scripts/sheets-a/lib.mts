// Shared helpers for the workstream-A sheet builders (scripts/sheets-a/*.mts).
//
// Every builder reads a public source (the sheet's own page or spreadsheet export, or a public
// GitHub mirror of it), normalises each entry to one practice URL, validates LeetCode slugs with
// fetchLeetcodeQuestion and GeeksforGeeks slugs with GFG's public problem endpoint, and writes
// src/data/sheets/a/<id>.json.
//
// Only titles, difficulties, URLs, topic tags and section names are stored: never problem
// statements, editorials or videos.
//
// Network lookups are cached in the OS temp dir between runs; SHEETS_A_FRESH=1 ignores the cache.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchLeetcodeQuestion, type LeetcodeQuestion } from "../../src/lib/platforms/leetcode";
import { parseQuestionUrl } from "../../src/lib/questions";
import type { Sheet, SheetProblem } from "../../src/lib/tracker";
import { canonicalUrl, tidyTitle } from "./parse.ts";

export * from "./parse.ts";

export const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

export const OUT_DIR = new URL("../../src/data/sheets/a/", import.meta.url);
export const CATEGORY = "DSA sheets";

const FRESH = process.env.SHEETS_A_FRESH === "1";
const CACHE_DIR = join(tmpdir(), "codfollow-sheets-a");
mkdirSync(CACHE_DIR, { recursive: true });

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------
// Polite fetching: one request at a time per host, at least `gapMs` apart, cached on disk.
// ---------------------------------------------------------------------------------------------

const lastHit = new Map<string, number>();

async function throttle(url: string, gapMs: number) {
  const host = new URL(url).host;
  const wait = (lastHit.get(host) ?? 0) + gapMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
}

export interface Fetched {
  status: number;
  url: string;
  body: Buffer;
}

export async function fetchRaw(url: string, { gapMs = 150, cache = true }: { gapMs?: number; cache?: boolean } = {}): Promise<Fetched> {
  const key = createHash("sha1").update(url).digest("hex");
  const metaFile = join(CACHE_DIR, `${key}.json`);
  const bodyFile = join(CACHE_DIR, `${key}.bin`);
  if (cache && !FRESH && existsSync(metaFile) && existsSync(bodyFile)) {
    const meta = JSON.parse(readFileSync(metaFile, "utf8")) as { status: number; url: string };
    return { ...meta, body: readFileSync(bodyFile) };
  }
  for (let attempt = 0; ; attempt++) {
    await throttle(url, gapMs);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": BROWSER_UA, Accept: "text/html,application/json;q=0.9,*/*;q=0.8" },
        redirect: "follow",
        signal: AbortSignal.timeout(30_000),
      });
      const out: Fetched = { status: res.status, url: res.url, body: Buffer.from(await res.arrayBuffer()) };
      // A CDN answers bursts with 429 or an HTML 403 page: back off and retry rather than record
      // a false miss. A JSON 401/403 from an API is a real answer (e.g. a members-only problem).
      const isJson = (res.headers.get("content-type") ?? "").includes("json");
      const throttled = res.status === 429 || res.status >= 500 || (res.status === 403 && !isJson);
      if (throttled && attempt < 2) {
        await sleep(5000 * 2 ** attempt);
        continue;
      }
      if (cache && !throttled && [200, 401, 403, 404, 410].includes(res.status)) {
        writeFileSync(bodyFile, out.body);
        writeFileSync(metaFile, JSON.stringify({ status: out.status, url: out.url }));
      }
      return out;
    } catch (e) {
      if (attempt >= 3) throw new Error(`${url}: ${(e as Error).message}`);
      await sleep(1500 * (attempt + 1));
    }
  }
}

export async function fetchText(url: string, opts?: { gapMs?: number; cache?: boolean }): Promise<string> {
  const r = await fetchRaw(url, opts);
  if (r.status >= 400) throw new Error(`${r.status} from ${url}`);
  return r.body.toString("utf8");
}

// ---------------------------------------------------------------------------------------------
// Build report
// ---------------------------------------------------------------------------------------------

export class Report {
  readonly issues: string[] = [];
  readonly notes: string[] = [];
  constructor(readonly sheetId: string) {}
  issue(msg: string) {
    this.issues.push(msg);
    console.warn(`  ! [${this.sheetId}] ${msg}`);
  }
  note(msg: string) {
    this.notes.push(msg);
  }
  print() {
    console.log(`[${this.sheetId}] ${this.notes.length} note(s), ${this.issues.length} unresolved`);
    for (const n of this.notes) console.log(`    · ${n}`);
    for (const i of this.issues) console.log(`    UNRESOLVED ${i}`);
  }
}

// ---------------------------------------------------------------------------------------------
// LeetCode
// ---------------------------------------------------------------------------------------------

/** Slugs LeetCode renamed after a source list was written (old → current). */
export const LEETCODE_RENAMES: Record<string, string> = {
  "implement-strstr": "find-the-index-of-the-first-occurrence-in-a-string",
  "minimum-deletion-cost-to-avoid-repeating-letters": "minimum-time-to-make-rope-colorful",
};

const lcCacheFile = join(CACHE_DIR, "leetcode.json");
const readLcCache = (): Record<string, LeetcodeQuestion | null> => {
  try {
    return existsSync(lcCacheFile) ? JSON.parse(readFileSync(lcCacheFile, "utf8")) : {};
  } catch {
    return {}; // another builder was mid-write
  }
};
const lcCache = FRESH ? {} : readLcCache();
let lcLast = 0;

export async function leetcode(slug: string): Promise<LeetcodeQuestion | null> {
  const s = LEETCODE_RENAMES[slug] ?? slug;
  if (s in lcCache) return lcCache[s];
  const wait = lcLast + 120 - Date.now();
  if (wait > 0) await sleep(wait);
  let q: LeetcodeQuestion | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      q = await fetchLeetcodeQuestion(s);
      break;
    } catch {
      await sleep(1500 * (attempt + 1));
    }
  }
  lcLast = Date.now();
  lcCache[s] = q;
  // Builders may run side by side: merge with what is on disk instead of overwriting it.
  writeFileSync(lcCacheFile, JSON.stringify({ ...readLcCache(), ...lcCache }));
  return q;
}

export function leetcodeSlug(url: string): string | null {
  const m = /leetcode\.(?:com|cn)\/problems\/([a-z0-9-]+)/i.exec(url);
  return m ? m[1].toLowerCase() : null;
}

// ---------------------------------------------------------------------------------------------
// GeeksforGeeks
// ---------------------------------------------------------------------------------------------

/** A site kept refusing with rate-limit answers: retry the entry later instead of failing the build. */
export class Throttled extends Error {}

export interface GfgProblem {
  slug: string;
  title: string;
  difficulty: string;
}

const GFG_LEVEL: Record<string, string> = { School: "Easy", Basic: "Easy", Easy: "Easy", Medium: "Medium", Hard: "Hard" };

export function gfgPracticeSlug(url: string): string | null {
  const m = /geeksforgeeks\.org\/problems\/([^/?#]+)/i.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

const isGfgArticle = (url: string) => /geeksforgeeks\.org\//i.test(url) && !gfgPracticeSlug(url);

/** Official title + difficulty for a GFG practice problem (null when it no longer exists). */
export async function gfgProblem(slug: string): Promise<GfgProblem | null> {
  const r = await fetchRaw(`https://practiceapi.geeksforgeeks.org/api/vr/problems/${encodeURIComponent(slug)}/`, { gapMs: 300 });
  if ([401, 403, 404, 410].includes(r.status)) return null; // retired or members-only
  if (r.status !== 200) throw new Throttled(`${r.status} from GFG problem API (${slug})`);
  try {
    const j = JSON.parse(r.body.toString("utf8")) as { results?: { slug?: string; problem_name?: string; difficulty?: string } };
    const res = j.results;
    if (!res?.problem_name) return null;
    return { slug: res.slug || slug, title: res.problem_name.trim(), difficulty: GFG_LEVEL[res.difficulty ?? ""] ?? res.difficulty ?? "" };
  } catch {
    return null;
  }
}

/**
 * A GFG article carries a "Try it on GfG Practice" link to its practice problem. Returns that
 * problem's slug when the article links exactly one, so article-only sheet entries can point at
 * something the user can actually submit to.
 */
export async function gfgArticlePractice(url: string): Promise<string | null> {
  const r = await fetchRaw(url, { gapMs: 1500 });
  if (r.status === 404 || r.status === 410) return null;
  if (r.status !== 200) throw new Throttled(`${r.status} from ${url}`);
  const html = r.body.toString("utf8");
  const slugs = new Set<string>();
  for (const m of html.matchAll(/href="https?:\/\/(?:practice\.|www\.)?geeksforgeeks\.org\/problems\/([^/"?#]+)/gi)) slugs.add(m[1]);
  return slugs.size === 1 ? [...slugs][0] : null;
}

// ---------------------------------------------------------------------------------------------
// Resolving a sheet entry's links to one practice problem
// ---------------------------------------------------------------------------------------------

export interface RawEntry {
  title: string;
  /** Links in the order the sheet gives them. */
  links: string[];
  /** Difficulty from the sheet itself, used when the platform has none. */
  difficulty?: string;
  /** Section the entry belongs to. */
  section: string;
  /**
   * Used instead when the resolved problem is already in the sheet: e.g. takeuforward maps two
   * distinct TUF problems to the same LeetCode problem, so the second keeps its TUF page.
   */
  fallback?: SheetProblem;
}

const PRACTICE_HOSTS = /(?:naukri\.com\/code360|codingninjas\.com\/(?:codestudio|studio)|interviewbit\.com\/problems|spoj\.com\/problems|codeforces\.com\/(?:problemset|contest)|hackerrank\.com\/challenges|hackerearth\.com\/(?:practice|problem)|codechef\.com\/problems|takeuforward\.org\/practice\/|atcoder\.jp\/contests\/[^/]+\/tasks)/i;

export interface ResolvedProblem extends SheetProblem {
  /** How the URL was chosen, for the build report. */
  via: string;
}

/**
 * Picks one practice URL for an entry: LeetCode first, then GFG practice (including the problem a
 * GFG article links to), then other judges (Code360, InterviewBit, SPOJ, Codeforces, …).
 * Returns null when the entry only links to an article or video with no practice problem.
 */
export async function resolveEntry(e: RawEntry, report: Report): Promise<ResolvedProblem | null> {
  const links = [...new Set(e.links.filter((l) => /^https?:\/\//i.test(l?.trim() ?? "")).map((l) => l.trim()))];

  // 1. LeetCode
  for (const l of links) {
    const slug = leetcodeSlug(l);
    if (!slug) continue;
    const q = await leetcode(slug);
    if (q) return { title: q.title, url: `https://leetcode.com/problems/${q.slug}/`, difficulty: q.difficulty, platform: "leetcode", tags: q.tags.slice(0, 4), via: "leetcode" };
    report.issue(`LeetCode slug "${slug}" not found (${e.title})`);
  }

  // 2. GFG practice, directly or through the article's practice link
  for (const l of links) {
    let slug = gfgPracticeSlug(l);
    let via = "gfg";
    if (!slug && isGfgArticle(l)) {
      slug = await gfgArticlePractice(l);
      via = "gfg-article";
    }
    if (!slug) continue;
    const p = await gfgProblem(slug);
    if (p) return { title: p.title, url: `https://www.geeksforgeeks.org/problems/${p.slug}/1`, difficulty: p.difficulty || e.difficulty, platform: "gfg", via };
    report.note(`GFG problem "${slug}" unavailable (${e.title})`);
  }

  // 3. Any other judge
  for (const l of links) {
    if (!PRACTICE_HOSTS.test(l)) continue;
    const url = canonicalUrl(l);
    const parsed = parseQuestionUrl(url);
    if (!parsed) continue;
    return { title: tidyTitle(e.title), url: parsed.platform === "other" ? url : parsed.url, difficulty: e.difficulty, platform: parsed.platform, via: new URL(url).hostname };
  }

  return null;
}

// ---------------------------------------------------------------------------------------------
// Sheet assembly + output
// ---------------------------------------------------------------------------------------------

/** Groups resolved problems into sections (in first-seen order) and drops duplicate URLs. */
export function assemble(
  meta: Omit<Sheet, "sections" | "category"> & { category?: string },
  entries: { section: string; problem: ResolvedProblem; fallback?: SheetProblem }[],
  report: Report,
): Sheet {
  const seen = new Map<string, string>();
  const sections = new Map<string, SheetProblem[]>();
  for (const { section, fallback, ...rest } of entries) {
    let problem = rest.problem;
    const prev = seen.get(problem.url);
    if (prev && fallback && !seen.has(fallback.url)) {
      report.note(`"${fallback.title}" (${section}) shares ${problem.url} with an entry in "${prev}": using ${fallback.url}`);
      problem = { ...fallback, via: "fallback" };
    } else if (prev) {
      report.note(`duplicate ${problem.url} ("${problem.title}") in "${section}", first listed in "${prev}": kept once`);
      continue;
    }
    seen.set(problem.url, section);
    const { via: _via, ...p } = problem;
    p.title = tidyTitle(p.title);
    if (!p.difficulty) delete p.difficulty;
    if (!p.tags?.length) delete p.tags;
    const list = sections.get(section) ?? [];
    list.push(p);
    sections.set(section, list);
  }
  return {
    ...meta,
    category: meta.category ?? CATEGORY,
    sections: [...sections.entries()].filter(([, ps]) => ps.length).map(([name, problems]) => ({ name, problems })),
  };
}

export function writeSheet(sheet: Sheet, report: Report, extra: Record<string, number> = {}) {
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(new URL(`${sheet.id}.json`, OUT_DIR), JSON.stringify(sheet, null, 1) + "\n");
  const total = sheet.sections.reduce((n, s) => n + s.problems.length, 0);
  const byPlatform: Record<string, number> = {};
  for (const s of sheet.sections) for (const p of s.problems) byPlatform[p.platform] = (byPlatform[p.platform] ?? 0) + 1;
  console.log(`\n[${sheet.id}] ${total} problems in ${sheet.sections.length} sections`, byPlatform, extra);
  report.print();
}

/**
 * Runs the resolver over entries with a progress line. Entries that hit rate limiting (GFG's CDN
 * throttles bursts for minutes at a time) are retried after a pause, up to three more rounds.
 */
export async function resolveAll(entries: RawEntry[], report: Report) {
  const results: (ResolvedProblem | null | undefined)[] = new Array(entries.length);
  let pending = entries.map((_, k) => k);
  for (let round = 0; pending.length && round < 4; round++) {
    if (round) {
      console.log(`  [${report.sheetId}] ${pending.length} rate-limited, retrying in ${60 * round}s`);
      await sleep(60_000 * round);
    }
    const retry: number[] = [];
    for (const [n, k] of pending.entries()) {
      if ((n + 1) % 50 === 0) console.log(`  [${report.sheetId}] ${n + 1}/${pending.length}`);
      try {
        results[k] = await resolveEntry(entries[k], report);
      } catch (e) {
        if (!(e instanceof Throttled)) throw e;
        retry.push(k);
      }
    }
    pending = retry;
  }
  for (const k of pending) report.issue(`gave up after rate limiting: "${entries[k].title}" ${entries[k].links.join(", ")}`);

  const out: { section: string; problem: ResolvedProblem; fallback?: SheetProblem }[] = [];
  const skipped: RawEntry[] = [];
  entries.forEach((e, k) => {
    const p = results[k];
    if (p) out.push({ section: e.section, problem: p, fallback: e.fallback });
    else if (p === null) skipped.push(e);
  });
  for (const s of skipped) report.note(`skipped "${s.title}" (${s.section}): no practice problem behind ${s.links.join(", ") || "no link"}`);
  return { resolved: out, skipped };
}
