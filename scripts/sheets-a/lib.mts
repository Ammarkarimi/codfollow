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
import { inflateRawSync } from "node:zlib";
import { fetchLeetcodeQuestion, type LeetcodeQuestion } from "../../src/lib/platforms/leetcode";
import { parseQuestionUrl } from "../../src/lib/questions";
import type { Sheet, SheetProblem } from "../../src/lib/tracker";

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
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      const out: Fetched = { status: res.status, url: res.url, body: Buffer.from(await res.arrayBuffer()) };
      if (cache && res.status < 500) {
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
  const r = await fetchRaw(`https://practiceapi.geeksforgeeks.org/api/vr/problems/${encodeURIComponent(slug)}/`, { gapMs: 150 });
  if (r.status !== 200) return null;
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
  const r = await fetchRaw(url, { gapMs: 200 });
  if (r.status !== 200) return null;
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

/** Strip tracking parameters and normalise hosts that moved. */
export function canonicalUrl(raw: string): string {
  const u = new URL(raw.trim());
  u.hash = "";
  u.search = "";
  u.protocol = "https:";
  const host = u.hostname.replace(/^www\./, "");
  if (host === "codingninjas.com" && /^\/(codestudio|studio)\/problems\//.test(u.pathname)) {
    return `https://www.naukri.com/code360/problems/${u.pathname.split("/")[3]}`;
  }
  if (host === "naukri.com") u.hostname = "www.naukri.com";
  if (host === "interviewbit.com") {
    const slug = u.pathname.split("/").filter(Boolean)[1];
    if (slug) return `https://www.interviewbit.com/problems/${slug}/`;
  }
  if (host === "spoj.com") {
    const code = u.pathname.split("/").filter(Boolean)[1];
    if (code) return `https://www.spoj.com/problems/${code.toUpperCase()}/`;
  }
  return u.href;
}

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
  const links = e.links.filter((l) => /^https?:\/\//i.test(l?.trim() ?? "")).map((l) => l.trim());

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

export const tidyTitle = (s: string) =>
  s
    .replace(/\s+/g, " ")
    .replace(/\s*\(\s*\)\s*$/, "")
    .trim();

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

/** Runs the resolver over entries with a progress line. */
export async function resolveAll(entries: RawEntry[], report: Report) {
  const out: { section: string; problem: ResolvedProblem; fallback?: SheetProblem }[] = [];
  const skipped: RawEntry[] = [];
  let i = 0;
  for (const e of entries) {
    i++;
    if (i % 50 === 0) console.log(`  [${report.sheetId}] ${i}/${entries.length}`);
    const p = await resolveEntry(e, report);
    if (p) out.push({ section: e.section, problem: p, fallback: e.fallback });
    else skipped.push(e);
  }
  for (const s of skipped) report.note(`skipped "${s.title}" (${s.section}): no practice problem behind ${s.links.join(", ") || "no link"}`);
  return { resolved: out, skipped };
}

// ---------------------------------------------------------------------------------------------
// takeuforward.org: sheets are server-rendered React; the syllabus rides in the RSC payload
// ---------------------------------------------------------------------------------------------

export interface TufNode {
  id: number;
  slug: string;
  type: "category" | "item" | "contest";
  label: string;
  layoutType?: string;
  leetcode_link?: string;
  difficulty?: string;
  isPremium?: boolean;
  children?: TufNode[];
}

/** Concatenates the `self.__next_f.push([1, "…"])` chunks of a Next.js App Router page. */
export function rscPayload(html: string): string {
  let out = "";
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) out += JSON.parse(m[1]) as string;
  return out;
}

/** Reads the JSON value that starts at `start` (an object or array) without evaluating anything. */
export function readJsonValue(text: string, start: number): unknown {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === "\\") i++;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") {
      depth--;
      if (depth === 0) return JSON.parse(text.slice(start, i + 1));
    }
  }
  throw new Error("unterminated JSON value");
}

/** Decodes TUF's column-packed syllabus ({fields, rows, roots}) into a tree. */
export function tufSyllabus(html: string): { name: string; tree: TufNode[] } {
  const rsc = rscPayload(html);
  const at = rsc.indexOf('"sheet_syllabus":');
  if (at < 0) throw new Error("sheet_syllabus not found: page layout changed");
  const syl = readJsonValue(rsc, rsc.indexOf("{", at)) as { fields: string[][]; rows: unknown[][]; roots: number[] };
  const nameAt = rsc.indexOf('"info":{');
  const info = nameAt >= 0 ? (readJsonValue(rsc, rsc.indexOf("{", nameAt)) as { name?: string }) : {};
  const node = (i: number): TufNode => {
    const [shape, ...values] = syl.rows[i] as [number, ...unknown[]];
    const rec = Object.fromEntries(syl.fields[shape].map((f, k) => [f, values[k]])) as Record<string, unknown>;
    const n = rec as unknown as TufNode;
    if (Array.isArray(rec.children)) n.children = (rec.children as number[]).map(node);
    n.label = String(rec.label ?? "").trim();
    return n;
  };
  return { name: String(info.name ?? ""), tree: syl.roots.map(node) };
}

export const TUF_LEVEL: Record<string, string> = { basic: "Easy", core: "Medium", pro: "Hard" };

/** Practice URL of a TUF problem page (slugs keep their punctuation, percent-encoded). */
export const tufPracticeUrl = (slug: string) => `https://takeuforward.org/practice/dsa/${encodeURIComponent(slug)}`;

// ---------------------------------------------------------------------------------------------
// .xlsx reading (Google Sheets / Drive exports) without dependencies
// ---------------------------------------------------------------------------------------------

function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let k = 0; k < count; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad zip directory");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(dataAt, dataAt + size);
    files.set(name, method === 8 ? inflateRawSync(data) : Buffer.from(data));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

const textOf = (xml: string) => unescapeXml([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

export interface XlsxCell {
  value: string;
  /** Hyperlink target, if the cell has one. */
  link?: string;
  /** Solid fill colour (ARGB hex) of the cell, if any. */
  fill?: string;
}

export interface XlsxSheet {
  name: string;
  /** cells.get("B12") */
  cells: Map<string, XlsxCell>;
  maxRow: number;
}

export function readXlsx(buf: Buffer): XlsxSheet[] {
  const files = unzip(buf);
  const str = (name: string) => files.get(name)?.toString("utf8") ?? "";
  const shared = [...str("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));

  const styles = str("xl/styles.xml");
  const fills = [...styles.matchAll(/<fill>([\s\S]*?)<\/fill>/g)].map((m) => /<fgColor rgb="([0-9A-F]+)"/i.exec(m[1])?.[1]);
  const xfs = [...(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? "").matchAll(/<xf ([^>]*)/g)].map((m) => Number(/fillId="(\d+)"/.exec(m[1])?.[1] ?? 0));

  const rels = (xml: string) => {
    const out = new Map<string, string>();
    for (const m of xml.matchAll(/<Relationship ([^>]*?)\/?>/g)) {
      const id = /Id="([^"]+)"/.exec(m[1])?.[1];
      const target = /Target="([^"]+)"/.exec(m[1])?.[1];
      if (id && target) out.set(id, unescapeXml(target));
    }
    return out;
  };
  const wbRels = rels(str("xl/_rels/workbook.xml.rels"));

  const sheets: XlsxSheet[] = [];
  for (const m of str("xl/workbook.xml").matchAll(/<sheet ([^>]*?)\/?>/g)) {
    const name = unescapeXml(/name="([^"]+)"/.exec(m[1])?.[1] ?? "");
    const rid = /r:id="([^"]+)"/.exec(m[1])?.[1] ?? "";
    let target = (wbRels.get(rid) ?? "").replace(/^\//, "");
    if (!target.startsWith("xl/")) target = `xl/${target}`;
    const xml = str(target);
    const cells = new Map<string, XlsxCell>();
    let maxRow = 0;
    for (const c of xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, col, row, attrs, inner = ""] = c;
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      const is = /<is>([\s\S]*?)<\/is>/.exec(inner)?.[1];
      let value = "";
      if (/t="s"/.test(attrs) && v !== undefined) value = shared[Number(v)] ?? "";
      else if (is !== undefined) value = textOf(is);
      else if (v !== undefined) value = unescapeXml(v);
      const style = /\ss="(\d+)"/.exec(attrs)?.[1];
      const fill = style ? fills[xfs[Number(style)]] : undefined;
      cells.set(`${col}${row}`, { value, fill });
      maxRow = Math.max(maxRow, Number(row));
    }
    const sheetRels = rels(str(target.replace("worksheets/", "worksheets/_rels/") + ".rels"));
    for (const h of xml.matchAll(/<hyperlink ([^>]*?)\/?>/g)) {
      const ref = /ref="([^"]+)"/.exec(h[1])?.[1];
      const id = /r:id="([^"]+)"/.exec(h[1])?.[1];
      if (!ref || !id) continue;
      const cell = cells.get(ref) ?? { value: "" };
      cell.link = sheetRels.get(id);
      cells.set(ref, cell);
    }
    sheets.push({ name, cells, maxRow });
  }
  return sheets;
}

/** HYPERLINK("url","label") formulas are another way spreadsheets carry links. */
export const hyperlinkFormula = (s: string) => /HYPERLINK\(\s*"([^"]+)"/i.exec(s)?.[1];
