import { parseQuestionUrl } from "@/lib/questions";
import type { SolvedRow, SolverInfo, SolveSource } from "./types";

/**
 * "Who solved what": pure functions that turn activity events and public platform data
 * into one map keyed by a normalised problem key, so the same problem matches across sources
 * (https://leetcode.com/problems/two-sum/description/ == leetcode.cn/problems/two-sum == the LeetCode API slug).
 */

export interface RefInfo {
  key: string;
  url: string;
  guessTitle: string;
}

const titleFromSlug = (s: string) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();

export function refInfo(ref: string): RefInfo | null {
  if (ref.startsWith("arena:")) {
    const slug = ref.slice(6);
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(slug)) return null;
    return { key: `arena:${slug.toLowerCase()}`, url: `/arena/${slug}`, guessTitle: titleFromSlug(slug) };
  }
  const p = parseQuestionUrl(ref);
  if (!p) return null;
  return { key: p.platform === "other" ? p.key : p.key.toLowerCase(), url: p.url, guessTitle: p.guessTitle };
}

export const problemKey = (ref: string) => refInfo(ref)?.key ?? null;

export interface ActivityLike {
  userId: string;
  kind: string;
  ref: string;
  title: string;
  at: string;
  meta?: Record<string, string | number | boolean> | null;
}

export interface Solve {
  userId: string;
  key: string;
  url: string;
  title: string;
  at?: string;
  source: SolveSource;
}

/** Stable chronological order (ties keep input order). */
export function chronological<T extends { at: string }>(list: T[]): T[] {
  return list
    .map((e, i) => [e, i] as const)
    .sort((a, b) => (a[0].at < b[0].at ? -1 : a[0].at > b[0].at ? 1 : a[1] - b[1]))
    .map(([e]) => e);
}

/**
 * Replays activity in time order. A sheet tick counts until a later untick in the same sheet
 * (an untick without a sheetId clears every sheet); arena solves and daily challenges are permanent.
 */
export function solvesFromActivity(events: ActivityLike[]): Solve[] {
  const ticks = new Map<string, Map<string, string>>(); // user|key -> sheetId -> tick time
  const permanent = new Map<string, string>(); // user|key -> first solve time
  const info = new Map<string, { userId: string; ref: RefInfo; title: string }>();
  for (const e of chronological(events)) {
    const r = refInfo(e.ref);
    if (!r) continue;
    const id = `${e.userId}|${r.key}`;
    const prev = info.get(id);
    info.set(id, { userId: e.userId, ref: r, title: e.title.trim() || prev?.title || "" });
    const sheet = e.meta?.sheetId !== undefined ? String(e.meta.sheetId) : "";
    if (e.kind === "sheet_tick") {
      const m = ticks.get(id) ?? new Map<string, string>();
      if (!m.has(sheet)) m.set(sheet, e.at);
      ticks.set(id, m);
    } else if (e.kind === "sheet_untick") {
      if (sheet) ticks.get(id)?.delete(sheet);
      else ticks.delete(id);
    } else if (e.kind === "arena_solve" || e.kind === "daily_done") {
      if (!permanent.has(id)) permanent.set(id, e.at);
    }
  }
  const out: Solve[] = [];
  for (const [id, { userId, ref, title }] of info) {
    const times = [...(ticks.get(id)?.values() ?? [])];
    const p = permanent.get(id);
    if (p) times.push(p);
    if (!times.length) continue;
    out.push({ userId, key: ref.key, url: ref.url, title: title || ref.guessTitle, at: times.sort()[0], source: "codfollow" });
  }
  return out;
}

export interface CfSubmissionLike {
  creationTimeSeconds: number;
  verdict?: string;
  problem: { contestId?: number; index: string; name: string };
}

/** Every accepted Codeforces problem with its first AC time. Gym problems are skipped (they never appear in sheets). */
export function cfSolves(userId: string, submissions: CfSubmissionLike[]): Solve[] {
  const first = new Map<string, Solve>();
  for (const s of submissions) {
    const c = s.problem.contestId;
    if (s.verdict !== "OK" || !c || c >= 100000) continue;
    const r = refInfo(`https://codeforces.com/problemset/problem/${c}/${s.problem.index}`);
    if (!r) continue;
    const at = new Date(s.creationTimeSeconds * 1000).toISOString();
    const prev = first.get(r.key);
    if (!prev || (prev.at && at < prev.at)) first.set(r.key, { userId, key: r.key, url: r.url, title: `${c}${s.problem.index}. ${s.problem.name}`, at, source: "codeforces" });
  }
  return [...first.values()];
}

export interface LcAcLike {
  title: string;
  titleSlug: string;
  timestamp: string | number;
}

export function lcSolves(userId: string, list: LcAcLike[]): Solve[] {
  const first = new Map<string, Solve>();
  for (const s of list) {
    const r = refInfo(`https://leetcode.com/problems/${s.titleSlug}/`);
    const t = Number(s.timestamp);
    if (!r || !Number.isFinite(t)) continue;
    const at = new Date(t * 1000).toISOString();
    const prev = first.get(r.key);
    if (!prev || (prev.at && at < prev.at)) first.set(r.key, { userId, key: r.key, url: r.url, title: s.title || r.guessTitle, at, source: "leetcode" });
  }
  return [...first.values()];
}

export interface SolvedEntry {
  key: string;
  url: string;
  title: string;
  solvers: Map<string, SolverInfo>;
}
export type SolvedMap = Map<string, SolvedEntry>;

const TITLE_RANK: Record<SolveSource, number> = { codfollow: 3, leetcode: 2, codeforces: 1 };

/** ref key -> who solved it. A member solving through several sources is one solver with every source listed and the earliest time. */
export function mergeSolves(...lists: Solve[][]): SolvedMap {
  const map: SolvedMap = new Map();
  const titleRank = new Map<string, number>();
  for (const list of lists)
    for (const s of list) {
      let entry = map.get(s.key);
      if (!entry) {
        entry = { key: s.key, url: s.url, title: s.title, solvers: new Map() };
        map.set(s.key, entry);
        titleRank.set(s.key, TITLE_RANK[s.source]);
      } else if (TITLE_RANK[s.source] > (titleRank.get(s.key) ?? 0) && s.title) {
        entry.title = s.title;
        titleRank.set(s.key, TITLE_RANK[s.source]);
      }
      const prev = entry.solvers.get(s.userId);
      if (!prev) entry.solvers.set(s.userId, { userId: s.userId, at: s.at, sources: [s.source] });
      else {
        if (!prev.sources.includes(s.source)) prev.sources.push(s.source);
        if (s.at && (!prev.at || s.at < prev.at)) prev.at = s.at;
      }
    }
  return map;
}

export function toRow(entry: SolvedEntry | undefined, fallback: { key: string; url: string; title: string; difficulty?: string }): SolvedRow {
  const solvers = entry ? [...entry.solvers.values()].sort((a, b) => (a.at ?? "").localeCompare(b.at ?? "")) : [];
  const lastAt = solvers.reduce<string | undefined>((m, s) => (s.at && (!m || s.at > m) ? s.at : m), undefined);
  return { key: fallback.key, url: fallback.url, title: fallback.title || entry?.title || "", difficulty: fallback.difficulty, solvers, lastAt };
}

/**
 * "Everything" mode: problems with at least one solve since `sinceIso`, listing every member who
 * ever solved them. Most-solved first, then most recent.
 */
export function recentRows(map: SolvedMap, sinceIso: string, limit = 300): { rows: SolvedRow[]; truncated: boolean } {
  const rows: SolvedRow[] = [];
  for (const entry of map.values()) {
    const row = toRow(entry, { key: entry.key, url: entry.url, title: entry.title });
    if (row.solvers.some((s) => s.at && s.at >= sinceIso)) rows.push(row);
  }
  rows.sort((a, b) => b.solvers.length - a.solvers.length || (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || a.title.localeCompare(b.title));
  return { rows: rows.slice(0, limit), truncated: rows.length > limit };
}

/** Rows a member hasn't solved that at least one other member has: the group's recommendations. */
export function recommendations<T extends { solvers: { userId: string }[] }>(rows: T[], me: string): T[] {
  return rows.filter((r) => r.solvers.length > 0 && !r.solvers.some((s) => s.userId === me));
}
