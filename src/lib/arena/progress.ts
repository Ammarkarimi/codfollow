/**
 * Arena progress, stored locally:
 *   "cf:arena"          { v: 1, problems: { [slug]: ArenaEntry } }  (solved / attempted state)
 *   "cf:arena-history"  { [slug]: Submission[] }                      (last 20 submissions per problem)
 *   "cf:arena-code:<id>:<language>"                                   (editor drafts)
 *   "cf:arena-lang"                                                   (last language used)
 *
 * Every helper is safe to call during SSR (returns empty values). Other features read solved state
 * through getArenaProgress / isSolved and can subscribe with subscribeArenaProgress.
 */
import type { ArenaLanguage, Verdict } from "./types";

export const ARENA_KEY = "cf:arena";
export const ARENA_HISTORY_KEY = "cf:arena-history";
export const ARENA_LANG_KEY = "cf:arena-lang";
const CODE_PREFIX = "cf:arena-code:";
const CHANGE_EVENT = "cf:arena-progress";
const HISTORY_LIMIT = 20;

export interface ArenaEntry {
  status: "solved" | "attempted";
  /** Number of judged submissions (accepted or not). */
  attempts: number;
  firstSolvedAt?: string;
  lastAt: string;
  /** Languages this problem has been solved in. */
  languages: ArenaLanguage[];
}

export interface ArenaProgress {
  v: 1;
  problems: Record<string, ArenaEntry>;
}

export interface Submission {
  id: string;
  at: string;
  language: ArenaLanguage;
  verdict: Verdict;
  passed: number;
  total: number;
  /** Slowest test, ms. */
  timeMs: number;
  /** 1-based failing test (hidden tests are numbered after the samples). */
  failedAt?: number;
  code: string;
}

const EMPTY: ArenaProgress = { v: 1, problems: {} };
const hasWindow = () => typeof window !== "undefined";

function readJson<T>(key: string, fallback: T): T {
  if (!hasWindow()) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled */
  }
}

let cacheRaw: string | null | undefined;
let cacheValue: ArenaProgress = EMPTY;

/** Current progress. Returns the same object until it changes (safe for useSyncExternalStore). */
export function getArenaProgress(): ArenaProgress {
  if (!hasWindow()) return EMPTY;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(ARENA_KEY);
  } catch {
    /* disabled */
  }
  if (raw === cacheRaw) return cacheValue;
  cacheRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as ArenaProgress) : EMPTY;
    cacheValue = parsed && parsed.problems ? parsed : EMPTY;
  } catch {
    cacheValue = EMPTY;
  }
  return cacheValue;
}

export const EMPTY_ARENA_PROGRESS = EMPTY;

export const isSolved = (slug: string, p: ArenaProgress = getArenaProgress()) => p.problems[slug]?.status === "solved";
export const isAttempted = (slug: string, p: ArenaProgress = getArenaProgress()) => p.problems[slug]?.status === "attempted";
export const solvedSlugs = (p: ArenaProgress = getArenaProgress()) =>
  Object.entries(p.problems)
    .filter(([, e]) => e.status === "solved")
    .map(([s]) => s);

function save(next: ArenaProgress) {
  writeJson(ARENA_KEY, next);
  if (hasWindow()) window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Record an accepted submission. Returns whether this was the first time the problem was solved. */
export function markSolved(slug: string, language: ArenaLanguage): { firstSolve: boolean } {
  const cur = getArenaProgress();
  const prev = cur.problems[slug];
  const now = new Date().toISOString();
  const firstSolve = prev?.status !== "solved";
  const entry: ArenaEntry = {
    status: "solved",
    attempts: (prev?.attempts ?? 0) + 1,
    firstSolvedAt: prev?.firstSolvedAt ?? now,
    lastAt: now,
    languages: [...new Set([...(prev?.languages ?? []), language])],
  };
  save({ v: 1, problems: { ...cur.problems, [slug]: entry } });
  return { firstSolve };
}

/** Record a failed submission. A solved problem stays solved. */
export function markAttempt(slug: string) {
  const cur = getArenaProgress();
  const prev = cur.problems[slug];
  const entry: ArenaEntry = {
    status: prev?.status === "solved" ? "solved" : "attempted",
    attempts: (prev?.attempts ?? 0) + 1,
    firstSolvedAt: prev?.firstSolvedAt,
    lastAt: new Date().toISOString(),
    languages: prev?.languages ?? [],
  };
  save({ v: 1, problems: { ...cur.problems, [slug]: entry } });
}

/** Subscribe to progress changes from this tab and from other tabs. */
export function subscribeArenaProgress(cb: () => void): () => void {
  if (!hasWindow()) return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === ARENA_KEY || e.key === ARENA_HISTORY_KEY) cb();
  };
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/* ---------- submission history ---------- */

export function getSubmissions(slug: string): Submission[] {
  return readJson<Record<string, Submission[]>>(ARENA_HISTORY_KEY, {})[slug] ?? [];
}

export function addSubmission(slug: string, s: Omit<Submission, "id" | "at">): Submission {
  const all = readJson<Record<string, Submission[]>>(ARENA_HISTORY_KEY, {});
  const sub: Submission = { ...s, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString() };
  all[slug] = [sub, ...(all[slug] ?? [])].slice(0, HISTORY_LIMIT);
  writeJson(ARENA_HISTORY_KEY, all);
  if (hasWindow()) window.dispatchEvent(new Event(CHANGE_EVENT));
  return sub;
}

/* ---------- editor drafts ---------- */

/** Draft slot: a language, or "stdin" for the scratchpad's saved input. */
export type DraftSlot = ArenaLanguage | "stdin";

/** `id` is a problem slug, "mock-<session>:<slug>", or "url:<external url>" for the scratchpad. */
export function loadCode(id: string, language: DraftSlot): string | null {
  if (!hasWindow()) return null;
  try {
    return localStorage.getItem(`${CODE_PREFIX}${id}:${language}`);
  } catch {
    return null;
  }
}

export function saveCode(id: string, language: DraftSlot, code: string) {
  if (!hasWindow()) return;
  try {
    localStorage.setItem(`${CODE_PREFIX}${id}:${language}`, code);
  } catch {
    /* storage full */
  }
}

export function clearCode(id: string, language: DraftSlot) {
  if (!hasWindow()) return;
  try {
    localStorage.removeItem(`${CODE_PREFIX}${id}:${language}`);
  } catch {
    /* ignore */
  }
}

export function getPreferredLanguage(): ArenaLanguage | null {
  if (!hasWindow()) return null;
  try {
    const v = localStorage.getItem(ARENA_LANG_KEY);
    return v === "javascript" || v === "python" || v === "cpp" || v === "java" ? v : null;
  } catch {
    return null;
  }
}

export function setPreferredLanguage(lang: ArenaLanguage) {
  if (!hasWindow()) return;
  try {
    localStorage.setItem(ARENA_LANG_KEY, lang);
  } catch {
    /* ignore */
  }
}
