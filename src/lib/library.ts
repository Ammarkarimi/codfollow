/**
 * Problem library: one searchable catalog of every public problem on LeetCode, Codeforces and AtCoder.
 *
 * Built server-side from each site's public listing and kept in memory for 24 hours:
 * - LeetCode: `questionList` GraphQL (100 per page, ~42 pages), falling back to `problemsetQuestionListV2`
 * - Codeforces: `problemset.problems` (one call)
 * - AtCoder: AtCoder Problems (kenkoooo) merged-problems + problem-models (difficulty) + contests (dates)
 * If a refresh fails after the cache expires, the last good copy keeps being served.
 *
 * Only metadata is stored: title, difficulty or rating, tags, acceptance or solver count, URL.
 */
import { cached, getJson } from "./http";
import { cfCall, type CfProblem } from "./platforms/codeforces";
import { leetcodeGraphql } from "./platforms/leetcode";

export type LibrarySource = "leetcode" | "codeforces" | "atcoder";
export const LIBRARY_SOURCES: LibrarySource[] = ["leetcode", "codeforces", "atcoder"];
export type LibrarySort = "default" | "easy" | "hard" | "popular" | "title";
export const LIBRARY_SORTS: LibrarySort[] = ["default", "easy", "hard", "popular", "title"];
export const LC_DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
export const PAGE_SIZE = 50;

export interface LibraryProblem {
  /** Unique within the source: LeetCode slug, Codeforces "1234A", AtCoder task id. */
  id: string;
  source: LibrarySource;
  /** Short display code: "1", "1234A", "ABC138 A". */
  code: string;
  title: string;
  url: string;
  difficulty?: "Easy" | "Medium" | "Hard";
  /** Codeforces rating, or AtCoder Problems' estimated difficulty. */
  rating?: number;
  /** LeetCode topic tags, Codeforces tags, AtCoder contest series. */
  tags: string[];
  /** LeetCode acceptance, 0–100. */
  acRate?: number;
  /** People who solved it (Codeforces, AtCoder). */
  solvedCount?: number;
  paidOnly?: boolean;
}

export interface LibraryQuery {
  source: LibrarySource;
  q: string;
  tag: string;
  difficulty: string;
  min?: number;
  max?: number;
  sort: LibrarySort;
  page: number;
  /** Hide LeetCode Premium problems. */
  free: boolean;
}

export interface LibraryResult {
  source: LibrarySource;
  items: LibraryProblem[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  /** Tag counts over the current filters (ignoring the tag filter itself). */
  tags: { name: string; count: number }[];
  /** Problems in the whole source. */
  sourceTotal: number;
  fetchedAt: string;
  stale?: boolean;
}

/* ---------------------------------------------------------------- query parsing */

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string {
  if (params instanceof URLSearchParams) return params.get(key) ?? "";
  const v = params[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

const num = (s: string) => {
  const n = Number(s);
  return s.trim() !== "" && Number.isFinite(n) ? Math.round(n) : undefined;
};

export function parseLibraryQuery(params: Params): LibraryQuery {
  const source = get(params, "source") as LibrarySource;
  const sort = get(params, "sort") as LibrarySort;
  const difficulty = get(params, "difficulty");
  return {
    source: LIBRARY_SOURCES.includes(source) ? source : "leetcode",
    q: get(params, "q").trim().slice(0, 100),
    tag: get(params, "tag").trim().slice(0, 60),
    difficulty: (LC_DIFFICULTIES as readonly string[]).includes(difficulty) ? difficulty : "",
    min: num(get(params, "min")),
    max: num(get(params, "max")),
    sort: LIBRARY_SORTS.includes(sort) ? sort : "default",
    page: Math.max(1, num(get(params, "page")) ?? 1),
    free: get(params, "free") === "1",
  };
}

/** Inverse of parseLibraryQuery; leaves out defaults so URLs stay short. */
export function libraryQueryString(q: Partial<LibraryQuery>): string {
  const sp = new URLSearchParams();
  if (q.source && q.source !== "leetcode") sp.set("source", q.source);
  if (q.q) sp.set("q", q.q);
  if (q.tag) sp.set("tag", q.tag);
  if (q.difficulty) sp.set("difficulty", q.difficulty);
  if (q.min !== undefined) sp.set("min", String(q.min));
  if (q.max !== undefined) sp.set("max", String(q.max));
  if (q.sort && q.sort !== "default") sp.set("sort", q.sort);
  if (q.free) sp.set("free", "1");
  if (q.page && q.page > 1) sp.set("page", String(q.page));
  return sp.toString();
}

/* ---------------------------------------------------------------- filter, sort, paginate (pure) */

export function filterLibrary(items: LibraryProblem[], q: Omit<LibraryQuery, "page" | "sort">, opts: { ignoreTag?: boolean } = {}): LibraryProblem[] {
  const words = q.q.toLowerCase().split(/\s+/).filter(Boolean);
  const ranged = q.min !== undefined || q.max !== undefined;
  return items.filter((p) => {
    if (q.free && p.paidOnly) return false;
    if (q.difficulty && p.difficulty !== q.difficulty) return false;
    if (!opts.ignoreTag && q.tag && !p.tags.includes(q.tag)) return false;
    if (ranged) {
      if (p.rating === undefined) return false;
      if (q.min !== undefined && p.rating < q.min) return false;
      if (q.max !== undefined && p.rating > q.max) return false;
    }
    if (words.length) {
      const hay = `${p.code} ${p.title} ${p.id}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

const DIFF_RANK: Record<string, number> = { Easy: 1, Medium: 2, Hard: 3 };

/** "default" keeps the source's natural order (LeetCode by number, the others newest first). */
export function sortLibrary(items: LibraryProblem[], sort: LibrarySort): LibraryProblem[] {
  if (sort === "default") return items;
  const out = [...items];
  const lvl = (p: LibraryProblem) => p.rating ?? (p.difficulty ? DIFF_RANK[p.difficulty] : undefined);
  const missingLast = (a?: number, b?: number) => (a === undefined ? 1 : 0) - (b === undefined ? 1 : 0);
  if (sort === "easy" || sort === "hard") {
    const dir = sort === "easy" ? 1 : -1;
    out.sort((a, b) => {
      const la = lvl(a);
      const lb = lvl(b);
      if (la === undefined || lb === undefined) return missingLast(la, lb);
      // Same level: higher acceptance / more solvers reads as easier.
      const ease = (p: LibraryProblem) => p.acRate ?? p.solvedCount ?? 0;
      return dir * (la - lb) || dir * (ease(b) - ease(a));
    });
  } else if (sort === "popular") {
    const pop = (p: LibraryProblem) => p.solvedCount ?? p.acRate;
    out.sort((a, b) => missingLast(pop(a), pop(b)) || (pop(b) ?? 0) - (pop(a) ?? 0));
  } else if (sort === "title") {
    out.sort((a, b) => a.title.localeCompare(b.title));
  }
  return out;
}

export function tagFacets(items: LibraryProblem[]): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const p of items) for (const t of p.tags) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE): { items: T[]; page: number; pages: number; total: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { items: items.slice((p - 1) * size, p * size), page: p, pages, total: items.length };
}

export function queryLibrary(data: LibraryData, q: LibraryQuery): LibraryResult {
  const base = filterLibrary(data.items, q, { ignoreTag: true });
  const filtered = q.tag ? base.filter((p) => p.tags.includes(q.tag)) : base;
  const page = paginate(sortLibrary(filtered, q.sort), q.page);
  return {
    source: data.source,
    ...page,
    pageSize: PAGE_SIZE,
    tags: tagFacets(base),
    sourceTotal: data.items.length,
    fetchedAt: data.fetchedAt,
    ...(data.stale ? { stale: true } : {}),
  };
}

/** Uniform random sample without replacement (partial Fisher–Yates). */
export function sample<T>(items: T[], n: number, rand: () => number = Math.random): T[] {
  const a = [...items];
  const k = Math.min(n, a.length);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rand() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}

/* ---------------------------------------------------------------- normalisation (pure) */

export interface LcRawQuestion {
  frontendQuestionId?: string;
  questionFrontendId?: string;
  title: string;
  titleSlug: string;
  difficulty: string;
  acRate: number;
  paidOnly?: boolean;
  isPaidOnly?: boolean;
  topicTags?: { name: string }[] | null;
}

export function normalizeLeetcode(raw: LcRawQuestion[]): LibraryProblem[] {
  const out: LibraryProblem[] = [];
  const seen = new Set<string>();
  for (const q of raw) {
    if (!q?.titleSlug || seen.has(q.titleSlug)) continue;
    seen.add(q.titleSlug);
    const d = (q.difficulty ?? "").toLowerCase();
    const difficulty = d === "easy" ? "Easy" : d === "medium" ? "Medium" : d === "hard" ? "Hard" : undefined;
    // questionList reports acceptance as a percentage, problemsetQuestionListV2 as a fraction.
    const ac = Number(q.acRate);
    const acRate = Number.isFinite(ac) ? Math.round((ac <= 1 ? ac * 100 : ac) * 10) / 10 : undefined;
    out.push({
      id: q.titleSlug,
      source: "leetcode",
      code: String(q.frontendQuestionId ?? q.questionFrontendId ?? ""),
      title: q.title,
      url: `https://leetcode.com/problems/${q.titleSlug}/`,
      difficulty,
      tags: (q.topicTags ?? []).map((t) => t.name),
      acRate,
      paidOnly: !!(q.paidOnly ?? q.isPaidOnly),
    });
  }
  return out.sort((a, b) => (Number(a.code) || Infinity) - (Number(b.code) || Infinity) || a.code.localeCompare(b.code));
}

export function normalizeCodeforces(problems: CfProblem[], stats: { contestId?: number; index: string; solvedCount: number }[]): LibraryProblem[] {
  const solved = new Map(stats.map((s) => [`${s.contestId}${s.index}`, s.solvedCount]));
  return problems
    .filter((p) => p.contestId && p.index && p.name)
    .sort((a, b) => b.contestId! - a.contestId! || a.index.localeCompare(b.index, "en", { numeric: true }))
    .map((p) => {
      const key = `${p.contestId}${p.index}`;
      return {
        id: key,
        source: "codeforces" as const,
        code: key,
        title: p.name,
        url: `https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`,
        rating: p.rating,
        tags: p.tags ?? [],
        solvedCount: solved.get(key),
      };
    });
}

export interface AcRawProblem {
  id: string;
  contest_id: string;
  problem_index: string;
  name: string;
  title?: string;
  solver_count?: number | null;
}
export interface AcRawModel {
  difficulty?: number;
}

/** AtCoder Problems' convention: stretch low estimates so they stay positive and ordered. */
export function clipAtcoderDifficulty(d: number): number {
  return Math.round(d >= 400 ? d : 400 / Math.exp((400 - d) / 400));
}

/** Contest series, used as AtCoder's "tags" (the site has no topic tags). */
export function atcoderSeries(contestId: string): string {
  const m = /^(abc|arc|agc|ahc|awc|past)\d/i.exec(contestId);
  if (m) return m[1].toUpperCase();
  if (/^joi/i.test(contestId)) return "JOI";
  return "Other";
}

/** AtCoder Daily Training re-publishes past ABC problems under new ids: skip the copies. */
const isAtcoderCopy = (contestId: string) => /^adt_/i.test(contestId);

export function normalizeAtcoder(problems: AcRawProblem[], models: Record<string, AcRawModel>, contestStart: Record<string, number> = {}): LibraryProblem[] {
  const seen = new Set<string>();
  const out: (LibraryProblem & { start: number })[] = [];
  for (const p of problems) {
    if (!p?.id || !p.contest_id || seen.has(p.id) || isAtcoderCopy(p.contest_id)) continue;
    seen.add(p.id);
    const d = models[p.id]?.difficulty;
    out.push({
      id: p.id,
      source: "atcoder",
      code: `${p.contest_id.toUpperCase()} ${p.problem_index}`,
      title: p.name,
      url: `https://atcoder.jp/contests/${p.contest_id}/tasks/${p.id}`,
      rating: typeof d === "number" && Number.isFinite(d) ? clipAtcoderDifficulty(d) : undefined,
      tags: [atcoderSeries(p.contest_id)],
      solvedCount: typeof p.solver_count === "number" ? p.solver_count : undefined,
      start: contestStart[p.contest_id] ?? 0,
    });
  }
  out.sort((a, b) => b.start - a.start || a.code.localeCompare(b.code, "en", { numeric: true }));
  return out.map(({ start: _start, ...p }) => p);
}

/* ---------------------------------------------------------------- server: loaders (cached 24 h) */

export interface LibraryData {
  source: LibrarySource;
  items: LibraryProblem[];
  fetchedAt: string;
  stale?: boolean;
}

const DAY = 24 * 3600_000;
const LC_PAGE = 100; // LeetCode caps `limit` at 100

const LC_V1 = `query list($skip: Int, $limit: Int) {
  problemsetQuestionList: questionList(categorySlug: "", limit: $limit, skip: $skip, filters: {}) {
    total: totalNum
    questions: data { frontendQuestionId: questionFrontendId title titleSlug difficulty acRate paidOnly: isPaidOnly topicTags { name } }
  }
}`;
const LC_V2 = `query list($skip: Int!, $limit: Int!) {
  problemsetQuestionListV2(categorySlug: "", limit: $limit, skip: $skip) {
    totalLength
    questions { questionFrontendId title titleSlug difficulty acRate paidOnly topicTags { name } }
  }
}`;

async function lcPage(skip: number, v2: boolean): Promise<{ total: number; questions: LcRawQuestion[] }> {
  if (v2) {
    const r = await leetcodeGraphql<{ data?: { problemsetQuestionListV2?: { totalLength: number; questions: LcRawQuestion[] } } }>(LC_V2, { skip, limit: LC_PAGE });
    const d = r.data?.problemsetQuestionListV2;
    if (!d) throw new Error("LeetCode problem list unavailable");
    return { total: d.totalLength, questions: d.questions };
  }
  const r = await leetcodeGraphql<{ data?: { problemsetQuestionList?: { total: number; questions: LcRawQuestion[] } } }>(LC_V1, { skip, limit: LC_PAGE });
  const d = r.data?.problemsetQuestionList;
  if (!d) throw new Error("LeetCode problem list unavailable");
  return d;
}

async function loadLeetcode(): Promise<LibraryProblem[]> {
  let v2 = false;
  const first = await lcPage(0, false).catch(() => {
    v2 = true;
    return lcPage(0, true);
  });
  const all = [...first.questions];
  const skips: number[] = [];
  for (let s = LC_PAGE; s < Math.min(first.total, 20_000); s += LC_PAGE) skips.push(s);
  for (let i = 0; i < skips.length; i += 8) {
    const batch = await Promise.all(skips.slice(i, i + 8).map((s) => lcPage(s, v2).catch(() => lcPage(s, v2))));
    for (const b of batch) all.push(...b.questions);
  }
  return normalizeLeetcode(all);
}

async function loadCodeforces(): Promise<LibraryProblem[]> {
  const ps = await cfCall<{ problems: CfProblem[]; problemStatistics: { contestId?: number; index: string; solvedCount: number }[] }>("problemset.problems", {});
  return normalizeCodeforces(ps.problems, ps.problemStatistics);
}

const KENKOOOO = "https://kenkoooo.com/atcoder/resources";

async function loadAtcoder(): Promise<LibraryProblem[]> {
  const [problems, models, contests] = await Promise.all([
    getJson<AcRawProblem[]>(`${KENKOOOO}/merged-problems.json`, { timeoutMs: 30000 }),
    getJson<Record<string, AcRawModel>>(`${KENKOOOO}/problem-models.json`, { timeoutMs: 30000 }).catch(() => ({})),
    getJson<{ id: string; start_epoch_second: number }[]>(`${KENKOOOO}/contests.json`, { timeoutMs: 30000 }).catch(() => []),
  ]);
  return normalizeAtcoder(problems, models, Object.fromEntries(contests.map((c) => [c.id, c.start_epoch_second])));
}

const LOADERS: Record<LibrarySource, () => Promise<LibraryProblem[]>> = {
  leetcode: loadLeetcode,
  codeforces: loadCodeforces,
  atcoder: loadAtcoder,
};

const lastGood = new Map<LibrarySource, LibraryData>();

export async function loadLibrary(source: LibrarySource): Promise<LibraryData> {
  try {
    const data = await cached(`library:${source}`, DAY, async (): Promise<LibraryData> => {
      const items = await LOADERS[source]();
      if (!items.length) throw new Error("Empty problem list");
      return { source, items, fetchedAt: new Date().toISOString() };
    });
    lastGood.set(source, data);
    return data;
  } catch (e) {
    const stale = lastGood.get(source);
    if (stale) return { ...stale, stale: true };
    throw e;
  }
}
