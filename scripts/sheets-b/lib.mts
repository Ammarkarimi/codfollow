// Shared helpers for the workstream-B sheet builders (scripts/sheets-b/*.mts).
// Every builder fetches its public source, validates each problem against the platform
// (LeetCode GraphQL / Codeforces problemset.problems) and writes src/data/sheets/b/<id>.json.
//
// Only problem titles, difficulties, URLs, tags and section names are stored: never statements.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getText, sleep } from "../../src/lib/http";
import { cfCall, type CfProblem } from "../../src/lib/platforms/codeforces";
import { fetchLeetcodeQuestion, type LeetcodeQuestion } from "../../src/lib/platforms/leetcode";
import type { Sheet, SheetProblem } from "../../src/lib/tracker";

export const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

export const OUT_DIR = new URL("../../src/data/sheets/b/", import.meta.url);

/** GET a public page or asset with a browser User-Agent (some sites refuse unknown agents). */
export async function fetchPage(url: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await getText(url, { headers: { "User-Agent": BROWSER_UA }, timeoutMs: 30_000 });
    } catch (e) {
      if (attempt >= 2) throw new Error(`${url}: ${(e as Error).message}`);
      await sleep(1000 * (attempt + 1));
    }
  }
}

/** Issues collected while building; printed at the end so nothing unresolvable goes unnoticed. */
export class Report {
  readonly issues: string[] = [];
  readonly notes: string[] = [];
  issue(msg: string) {
    this.issues.push(msg);
    console.warn("  ! " + msg);
  }
  note(msg: string) {
    this.notes.push(msg);
    console.log("  · " + msg);
  }
  print() {
    console.log(`\n${this.notes.length} note(s), ${this.issues.length} unresolved issue(s)`);
    for (const i of this.issues) console.log("  UNRESOLVED " + i);
  }
}

// ---------------------------------------------------------------------------------------------
// LeetCode
// ---------------------------------------------------------------------------------------------

/**
 * Slugs LeetCode has renamed since a source list was written (old slug → current slug).
 * `question(titleSlug)` returns null for an old slug, so these are applied before the lookup.
 */
export const LEETCODE_RENAMES: Record<string, string> = {};

// Lookups are cached on disk between runs (set SHEETS_B_FRESH=1 to ignore the cache).
const CACHE_DIR = join(tmpdir(), "codfollow-sheets-b");
const LC_CACHE_FILE = join(CACHE_DIR, "leetcode-questions.json");
const lcCache: Record<string, LeetcodeQuestion | null> =
  !process.env.SHEETS_B_FRESH && existsSync(LC_CACHE_FILE) ? JSON.parse(readFileSync(LC_CACHE_FILE, "utf8")) : {};
let lcDirty = 0;

function saveLcCache() {
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(LC_CACHE_FILE, JSON.stringify(lcCache));
  lcDirty = 0;
}

async function lookupLeetcode(slug: string): Promise<LeetcodeQuestion | null> {
  if (slug in lcCache) return lcCache[slug];
  let q: LeetcodeQuestion | null = null;
  for (let attempt = 0; ; attempt++) {
    try {
      q = await fetchLeetcodeQuestion(slug);
      break;
    } catch (e) {
      if (attempt >= 3) throw new Error(`LeetCode lookup failed for ${slug}: ${(e as Error).message}`);
      await sleep(1500 * (attempt + 1));
    }
  }
  await sleep(120); // be polite to LeetCode
  lcCache[slug] = q;
  if (++lcDirty >= 25) saveLcCache();
  return q;
}

export function slugFromLeetcodeLink(link: string): string {
  const m = link.match(/problems\/([^/?#]+)/);
  return (m ? m[1] : link).replace(/\/+$/, "").trim().toLowerCase();
}

/** Validates a LeetCode slug and returns the sheet entry with the official title/difficulty/tags. */
export async function leetcodeProblem(rawSlug: string, report: Report, ctx: string): Promise<SheetProblem | null> {
  const original = slugFromLeetcodeLink(rawSlug);
  const slug = LEETCODE_RENAMES[original] ?? original;
  const q = await lookupLeetcode(slug);
  if (!q) {
    report.issue(`${ctx}: LeetCode slug "${original}" not found`);
    return null;
  }
  if (slug !== original) report.note(`${ctx}: renamed slug ${original} → ${slug}`);
  return {
    title: q.title,
    url: `https://leetcode.com/problems/${q.slug}/`,
    difficulty: q.difficulty,
    platform: "leetcode",
    tags: q.tags.slice(0, 4),
  };
}

export function flushLeetcodeCache() {
  if (lcDirty) saveLcCache();
}

// ---------------------------------------------------------------------------------------------
// Codeforces
// ---------------------------------------------------------------------------------------------

let cfIndex: Map<string, CfProblem> | null = null;

/** Fetches problemset.problems once per run and indexes it by "<contestId><index>". */
export async function codeforcesProblemset(): Promise<Map<string, CfProblem>> {
  if (cfIndex) return cfIndex;
  const res = await cfCall<{ problems: CfProblem[] }>("problemset.problems", {});
  cfIndex = new Map(res.problems.filter((p) => p.contestId).map((p) => [`${p.contestId}${p.index}`, p]));
  console.log(`Codeforces problemset: ${cfIndex.size} problems`);
  return cfIndex;
}

export const codeforcesUrl = (contestId: number | string, index: string) =>
  `https://codeforces.com/problemset/problem/${contestId}/${index}`;

/** Parses /problemset/problem/<c>/<i> and /contest/<c>/problem/<i> links. */
export function parseCodeforcesLink(link: string): { contestId: number; index: string } | null {
  const m =
    link.match(/codeforces\.com\/problemset\/problem\/(\d+)\/([A-Za-z]\d?)\b/) ??
    link.match(/codeforces\.com\/contest\/(\d+)\/problem\/([A-Za-z]\d?)\b/);
  return m ? { contestId: Number(m[1]), index: m[2].toUpperCase() } : null;
}

/**
 * Validates a Codeforces problem; difficulty is the CF rating as a string ("1200").
 * Problems shared by parallel Div. 1 / Div. 2 rounds are listed once in the problemset, under
 * one of the two (adjacent) contest ids; when `title` is given, that twin is looked up by name.
 */
export async function codeforcesProblem(
  contestId: number,
  index: string,
  report: Report,
  ctx: string,
  title?: string,
): Promise<SheetProblem | null> {
  const set = await codeforcesProblemset();
  let p = set.get(`${contestId}${index.toUpperCase()}`);
  if (!p && title) {
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const twins = [...set.values()].filter(
      (q) => (q.contestId === contestId - 1 || q.contestId === contestId + 1) && norm(q.name) === norm(title),
    );
    if (twins.length === 1) {
      p = twins[0];
      report.note(`${ctx}: ${contestId}${index} is listed in the problemset as ${p.contestId}${p.index} (parallel round)`);
    }
  }
  if (!p) {
    report.issue(`${ctx}: Codeforces ${contestId}${index} is not in problemset.problems`);
    return null;
  }
  return {
    title: p.name,
    url: codeforcesUrl(p.contestId!, p.index),
    difficulty: p.rating ? String(p.rating) : undefined,
    platform: "codeforces",
    tags: p.tags,
  };
}

// ---------------------------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------------------------

export type SheetMeta = Omit<Sheet, "sections">;

/** Drops empty sections and repeated URLs (a sheet must not list the same problem twice). */
export function makeSheet(meta: SheetMeta, sections: Sheet["sections"], report: Report): Sheet {
  const seen = new Map<string, string>();
  const out: Sheet["sections"] = [];
  for (const s of sections) {
    const problems = s.problems.filter((p) => {
      const first = seen.get(p.url);
      if (first) {
        report.note(`${meta.id}: "${p.title}" repeated in "${s.name}" (first in "${first}"); kept once`);
        return false;
      }
      seen.set(p.url, s.name);
      return true;
    });
    if (problems.length) out.push({ name: s.name, problems });
  }
  return { ...meta, sections: out };
}

export function writeSheet(sheet: Sheet, expected?: number) {
  mkdirSync(OUT_DIR, { recursive: true });
  const total = sheet.sections.reduce((n, s) => n + s.problems.length, 0);
  writeFileSync(new URL(`${sheet.id}.json`, OUT_DIR), JSON.stringify(sheet, null, 1) + "\n");
  const warn = expected !== undefined && total !== expected ? `  (expected ${expected})` : "";
  console.log(`wrote ${sheet.id}.json: ${total} problems in ${sheet.sections.length} sections${warn}`);
  return total;
}

/** Decodes the escapes of a JavaScript string literal body (\\n, \\', \\uXXXX, \\xXX, …). */
export function unescapeJs(s: string): string {
  const simple: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0" };
  return s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, e: string) => {
    if (e[0] === "u" && e.length > 1) return String.fromCodePoint(parseInt(e.replace(/[u{}]/g, ""), 16));
    if (e[0] === "x" && e.length === 3) return String.fromCharCode(parseInt(e.slice(1), 16));
    return simple[e] ?? e;
  });
}

/** Order-preserving group-by. */
export function groupBy<T>(items: T[], key: (t: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const list = m.get(k);
    if (list) list.push(it);
    else m.set(k, [it]);
  }
  return [...m.entries()];
}
