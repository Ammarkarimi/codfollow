/**
 * Company-wise problem lists.
 *
 * - GeeksforGeeks publishes company tags on its public practice API, with counts
 *   (`/api/vr/problems/tags/`) and per-company problem lists (`/api/vr/problems/?company=`).
 * - LeetCode's public GraphQL exposes only the company directory with counts; the per-company
 *   lists need Premium, so we link out to them and never try to read them.
 *
 * Only problem metadata is kept (title, difficulty, accuracy, submissions, tags, URL).
 */
import { cached, getJson } from "./http";
import { leetcodeGraphql } from "./platforms/leetcode";
import { parseQuestionUrl } from "./questions";
import { canonicalTopic } from "./topics";

const DAY = 24 * 3600_000;
const GFG_API = "https://practiceapi.geeksforgeeks.org/api/vr/problems/";

export interface GfgTag {
  /** "C" = company, "T" = topic. */
  type: string;
  count: number;
  tag: string;
  classification?: string;
}

export interface LcCompany {
  name: string;
  slug: string;
  questionCount: number;
}

export interface CompanyEntry {
  /** Route slug: LeetCode's company slug when the company exists there, so links line up. */
  slug: string;
  name: string;
  /** Exact GeeksforGeeks company-tag names merged into this company (e.g. "D-E-Shaw" and "DE Shaw"). */
  gfgTags: string[];
  /** Public GeeksforGeeks problems tagged with this company. */
  gfgCount: number;
  lcSlug?: string;
  /** Problems LeetCode tags with this company (the list itself is Premium-only). */
  lcCount?: number;
  /** Other names people search for ("Facebook" for Meta). */
  aliases: string[];
}

export interface GfgRawProblem {
  problem_name?: string;
  slug?: string;
  difficulty?: string;
  accuracy?: string | number;
  all_submissions?: number;
  problem_url?: string;
  tags?: { company_tags?: string[] | null; topic_tags?: string[] | null } | null;
}

interface GfgPage {
  count: number;
  total: number;
  next: number | null;
  results: GfgRawProblem[];
}

export interface CompanyProblem {
  /** GeeksforGeeks problem slug. */
  id: string;
  title: string;
  /** Canonical URL (same form the tracker and sheet progress use). */
  url: string;
  difficulty: string;
  /** Acceptance, 0–100. */
  accuracy: number;
  submissions: number;
  topics: string[];
  /** GeeksforGeeks company-tag names. */
  companies: string[];
}

/* ---------------------------------------------------------------- slugs & names */

export const compactKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[.*'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * GeeksforGeeks tag names that don't match LeetCode's company names, keyed by compactKey.
 * Value is the LeetCode slug the tag is merged into.
 */
const GFG_TO_LC: Record<string, string> = {
  walmart: "walmart-labs",
  oyorooms: "oyo",
  sapient: "publicis-sapient",
  targetcorporation: "target",
  cadenceindia: "cadence",
  citicorp: "citi",
  yatracom: "yatra",
  tejasnetwork: "tejas-networks",
  mahindracomviva: "comviva",
  one97: "paytm", // One97 Communications runs Paytm
  hackwithinfy: "infosys", // Infosys' hiring contest
};

/** LeetCode's names win, unless they are lowercase or a single letter ("tcs", "X"). */
function displayName(gfgNames: string[], lcName?: string): string {
  if (lcName && lcName.length > 1 && lcName !== lcName.toLowerCase()) return lcName;
  if (gfgNames.length) return gfgNames[0];
  const n = lcName ?? "";
  return n.charAt(0).toUpperCase() + n.slice(1);
}

/**
 * Merge GeeksforGeeks company tags with LeetCode's company directory.
 * Companies with public GFG problems come first; LeetCode-only companies are kept
 * (with at least `minLcCount` tagged problems) so search still finds them.
 */
export function buildDirectory(gfg: GfgTag[], lc: LcCompany[], minLcCount = 1): CompanyEntry[] {
  const lcBySlug = new Map(lc.map((c) => [c.slug, c]));
  const lcByKey = new Map<string, LcCompany>();
  for (const c of lc) {
    for (const k of [compactKey(c.slug), compactKey(c.name)]) if (k && !lcByKey.has(k)) lcByKey.set(k, c);
  }

  const out = new Map<string, CompanyEntry & { lcName?: string }>();
  for (const t of gfg) {
    if (t.type !== "C" || !(t.count > 0) || !t.tag?.trim()) continue;
    const k = compactKey(t.tag);
    const alias = GFG_TO_LC[k];
    const match = alias ? lcBySlug.get(alias) : lcByKey.get(k);
    const slug = match?.slug ?? alias ?? slugify(t.tag);
    if (!slug) continue;
    const e = out.get(slug) ?? { slug, name: "", gfgTags: [], gfgCount: 0, lcSlug: match?.slug, lcCount: match?.questionCount, lcName: match?.name, aliases: [] };
    if (!e.gfgTags.includes(t.tag)) {
      e.gfgTags.push(t.tag);
      e.gfgCount += t.count;
    }
    out.set(slug, e);
  }
  for (const c of lc) {
    if (out.has(c.slug) || !(c.questionCount >= minLcCount)) continue;
    out.set(c.slug, { slug: c.slug, name: "", gfgTags: [], gfgCount: 0, lcSlug: c.slug, lcCount: c.questionCount, lcName: c.name, aliases: [] });
  }

  return [...out.values()]
    .map(({ lcName, ...e }) => {
      const name = displayName(e.gfgTags, lcName);
      const aliases = [...new Set([...e.gfgTags, lcName ?? ""].filter((a) => a && a !== name))];
      return { ...e, name, aliases };
    })
    .sort((a, b) => b.gfgCount - a.gfgCount || (b.lcCount ?? 0) - (a.lcCount ?? 0) || a.name.localeCompare(b.name));
}

export function searchDirectory(list: CompanyEntry[], q: string): CompanyEntry[] {
  const k = compactKey(q);
  if (!k) return list;
  return list.filter((c) => [c.name, c.slug, ...c.aliases].some((n) => compactKey(n).includes(k)));
}

/** GFG company-tag name → directory slug, for "also asked at" chips. */
export function gfgSlugMap(dir: CompanyEntry[]): Record<string, string> {
  const m: Record<string, string> = {};
  for (const c of dir) for (const t of c.gfgTags) m[t] = c.slug;
  return m;
}

/**
 * Other companies that ask a problem, resolved to directory entries and de-duplicated
 * (several GFG tags can map to one company, e.g. "D-E-Shaw" and "DE Shaw").
 */
export function alsoAskedAt(
  tags: string[],
  company: Pick<CompanyEntry, "slug" | "gfgTags">,
  related: Record<string, { slug: string; name: string }>,
): { slug: string; name: string }[] {
  const seen = new Set([company.slug]);
  const out: { slug: string; name: string }[] = [];
  for (const tag of tags) {
    if (company.gfgTags.includes(tag)) continue;
    const c = related[tag] ?? { slug: "", name: tag };
    const key = c.slug || `tag:${tag}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

/** The directory entries a problem list refers to, so the client gets ~dozens of entries, not all 700. */
export function relatedCompanies(problems: CompanyProblem[], dir: CompanyEntry[]): Record<string, { slug: string; name: string }> {
  const bySlug = gfgSlugMap(dir);
  const names = new Map(dir.map((c) => [c.slug, c.name]));
  const out: Record<string, { slug: string; name: string }> = {};
  for (const p of problems)
    for (const tag of p.companies) {
      const slug = bySlug[tag];
      if (slug && !out[tag]) out[tag] = { slug, name: names.get(slug) ?? tag };
    }
  return out;
}

/* ---------------------------------------------------------------- links out */

export const leetcodeCompanyUrl = (slug: string) => `https://leetcode.com/company/${slug}/`;
export const problemsLabel = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "problem" : "problems"}`;
export const gfgCompanyUrl = (tag: string) =>
  `https://www.geeksforgeeks.org/explore?page=1&company=${encodeURIComponent(tag)}&sortBy=submissions`;

export function interviewLinks(name: string) {
  return {
    leetcode: `https://leetcode.com/discuss/interview-experience?currentPage=1&orderBy=most_relevant&query=${encodeURIComponent(name)}`,
    gfg: `https://www.geeksforgeeks.org/search/?gq=${encodeURIComponent(`${name} interview experience`)}`,
  };
}

/* ---------------------------------------------------------------- normalisation */

/** GFG topic tags mix styles ("sliding-window", "Bit Magic", "Hash"); map them onto the shared vocabulary. */
const GFG_TOPICS: Record<string, string> = {
  hash: "Hashing",
  map: "Hashing",
  set: "Hashing",
  mathematical: "Math",
  mathematics: "Math",
  numbers: "Math",
  "bit magic": "Bit Manipulation",
  "binary representation": "Bit Manipulation",
  "two pointer algorithm": "Two Pointers",
  "priority queue": "Heap",
  dfs: "DFS / BFS",
  bfs: "DFS / BFS",
  traversal: "DFS / BFS",
  "disjoint set": "Union Find",
  "segment tree": "Segment / Fenwick Tree",
  "advanced data structure": "Data Structures",
  "constructive algo": "Constructive",
  searching: "Searching",
  sieve: "Number Theory",
  "prime number": "Number Theory",
  "modular arithmetic": "Number Theory",
  combinatorial: "Combinatorics",
  geometric: "Geometry",
  kadane: "Dynamic Programming",
  lcs: "Dynamic Programming",
  "pattern searching": "Strings",
  "doubly linked list": "Linked List",
  "circular linked list": "Linked List",
};

/** Language and course tags say nothing about the problem. */
const NOISE_TOPIC = /^(cpp|c|c#|csharp|java|python|javascript|stl|oop|class|functions|pointers|operators|data type|misc|algorithms|practice problems|tutorial problems|programming language|(python|cpp|java|c)[- ].*)$/i;

export function tidyTopic(raw: string): string | null {
  const t = raw.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || NOISE_TOPIC.test(t)) return null;
  const mapped = GFG_TOPICS[t.toLowerCase()];
  if (mapped) return mapped;
  return canonicalTopic(t);
}

export function parseAccuracy(v: string | number | undefined | null): number {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace("%", ""));
  return Number.isFinite(n) ? Math.round(Math.max(0, Math.min(100, n)) * 100) / 100 : 0;
}

export function normalizeGfgProblem(r: GfgRawProblem): CompanyProblem | null {
  const slug = r.slug?.trim();
  const title = r.problem_name?.trim();
  if (!slug || !title) return null;
  const url = parseQuestionUrl(r.problem_url || `https://www.geeksforgeeks.org/problems/${slug}/1`)?.url ?? `https://www.geeksforgeeks.org/problems/${slug}/1`;
  const topics = [...new Set((r.tags?.topic_tags ?? []).map(tidyTopic).filter((t): t is string => !!t))];
  return {
    id: slug,
    title,
    url,
    difficulty: r.difficulty?.trim() || "Unrated",
    accuracy: parseAccuracy(r.accuracy),
    submissions: Math.max(0, Number(r.all_submissions) || 0),
    topics,
    companies: [...new Set((r.tags?.company_tags ?? []).map((c) => c.trim()).filter(Boolean))],
  };
}

/** Normalise and de-duplicate (a company can span several GFG tags that share problems). */
export function mergeProblems(lists: GfgRawProblem[][]): CompanyProblem[] {
  const seen = new Map<string, CompanyProblem>();
  for (const list of lists)
    for (const raw of list) {
      const p = normalizeGfgProblem(raw);
      if (p && !seen.has(p.id)) seen.set(p.id, p);
    }
  return [...seen.values()].sort((a, b) => b.submissions - a.submissions);
}

/* ---------------------------------------------------------------- filter & sort (client and server) */

export const DIFFICULTY_ORDER = ["School", "Basic", "Easy", "Medium", "Hard"];

export type CompanySort = "submissions" | "hardest" | "title";

export interface CompanyFilter {
  q?: string;
  difficulty?: string;
  topic?: string;
  /** URLs to leave out (solved). */
  hide?: Set<string>;
}

export function filterCompanyProblems(list: CompanyProblem[], f: CompanyFilter): CompanyProblem[] {
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter(
    (p) =>
      (!f.difficulty || p.difficulty === f.difficulty) &&
      (!f.topic || p.topics.includes(f.topic)) &&
      (!f.hide || !f.hide.has(p.url)) &&
      (!words.length || words.every((w) => p.title.toLowerCase().includes(w))),
  );
}

export function sortCompanyProblems(list: CompanyProblem[], sort: CompanySort): CompanyProblem[] {
  const out = [...list];
  if (sort === "hardest") out.sort((a, b) => a.accuracy - b.accuracy || b.submissions - a.submissions);
  else if (sort === "title") out.sort((a, b) => a.title.localeCompare(b.title));
  else out.sort((a, b) => b.submissions - a.submissions);
  return out;
}

export function countBy(values: string[]): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/* ---------------------------------------------------------------- server: fetching (cached 24 h) */

async function fetchGfgTags(): Promise<GfgTag[]> {
  return cached("gfg:tags", DAY, async () => {
    const res = await getJson<{ tags?: GfgTag[] }>(`${GFG_API}tags/`);
    if (!Array.isArray(res.tags)) throw new Error("Unexpected response from GeeksforGeeks");
    return res.tags;
  });
}

async function fetchLcCompanies(): Promise<LcCompany[]> {
  return cached("lc:companyTags", DAY, async () => {
    const res = await leetcodeGraphql<{ data?: { companyTags?: LcCompany[] | null } }>("query { companyTags { name slug questionCount } }", {});
    const list = res.data?.companyTags;
    if (!Array.isArray(list)) throw new Error("Unexpected response from LeetCode");
    return list;
  });
}

export interface Directory {
  companies: CompanyEntry[];
  /** Sources that failed this time; the other one still renders. */
  failed: ("gfg" | "leetcode")[];
}

export async function getDirectory(): Promise<Directory> {
  const [gfg, lc] = await Promise.allSettled([fetchGfgTags(), fetchLcCompanies()]);
  const failed: Directory["failed"] = [];
  if (gfg.status === "rejected") failed.push("gfg");
  if (lc.status === "rejected") failed.push("leetcode");
  if (failed.length === 2) throw new Error("Couldn't reach GeeksforGeeks or LeetCode just now");
  return {
    companies: buildDirectory(gfg.status === "fulfilled" ? gfg.value : [], lc.status === "fulfilled" ? lc.value : []),
    failed,
  };
}

async function fetchGfgPage(tag: string, page: number): Promise<GfgPage> {
  const url = `${GFG_API}?pageMode=explore&page=${page}&company=${encodeURIComponent(tag)}&sortBy=submissions`;
  try {
    return await getJson<GfgPage>(url, { timeoutMs: 20000 });
  } catch {
    return getJson<GfgPage>(url, { timeoutMs: 20000 }); // one more try before giving up on the list
  }
}

/** Every public problem for one GFG company tag (30 per page, fetched 5 pages at a time). */
async function fetchGfgCompanyTag(tag: string): Promise<GfgRawProblem[]> {
  return cached(`gfg:company:${tag}`, DAY, async () => {
    const first = await fetchGfgPage(tag, 1);
    const perPage = first.results?.length || 30;
    const pages = Math.min(80, Math.ceil((first.total || 0) / perPage));
    const all = [...(first.results ?? [])];
    const rest = Array.from({ length: Math.max(0, pages - 1) }, (_, i) => i + 2);
    for (let i = 0; i < rest.length; i += 5) {
      const batch = await Promise.all(rest.slice(i, i + 5).map((p) => fetchGfgPage(tag, p)));
      for (const b of batch) all.push(...(b.results ?? []));
    }
    return all;
  });
}

export async function getCompanyProblems(c: CompanyEntry): Promise<CompanyProblem[]> {
  if (!c.gfgTags.length) return [];
  return mergeProblems(await Promise.all(c.gfgTags.map(fetchGfgCompanyTag)));
}

export async function getCompany(slug: string): Promise<{ company: CompanyEntry; directory: CompanyEntry[] } | null> {
  const { companies } = await getDirectory();
  const company = companies.find((c) => c.slug === slug);
  return company ? { company, directory: companies } : null;
}
