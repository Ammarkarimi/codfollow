/**
 * Which localStorage keys follow a signed-in account across devices, and how two copies merge.
 * Pure functions: shared by the browser sync engine, the /api/state route and tests.
 */

const EXACT = new Set([
  "cf:profile",
  "cf:tracker",
  "cf:sheets",
  "cf:sheet-progress",
  "cf:friends",
  "cf:reminders",
  "cf:activity",
  "cf:arena",
  "cf:arena-history",
  "cf:arena-lang",
  "cf:arena-mock",
  "cf:goals",
  "cf:achievements-seen",
]);
const PREFIXES = ["cf:arena-code:"];

export const MAX_VALUE_BYTES = 1_500_000;
export const MAX_KEYS = 400;

export function isSyncedKey(key: string): boolean {
  if (typeof key !== "string" || key.length > 200) return false;
  return EXACT.has(key) || PREFIXES.some((p) => key.startsWith(p));
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

const isObj = (v: unknown): v is Record<string, Json> => !!v && typeof v === "object" && !Array.isArray(v);
const idOf = (v: Json): string | null => (isObj(v) && typeof v.id === "string" ? v.id : null);

/**
 * Merge two copies of the same value. `preferA` says which side is newer: it wins on conflicts,
 * while entries only one side has are kept from both.
 * - objects: merged key by key, recursively
 * - arrays of objects with an `id`: union by id (activity log, tracker, custom sheets, submissions)
 * - anything else: the newer side
 */
export function mergeJson(a: Json, b: Json, preferA: boolean): Json {
  if (isObj(a) && isObj(b)) {
    const out: Record<string, Json> = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in a)) out[k] = b[k];
      else if (!(k in b)) out[k] = a[k];
      else out[k] = mergeJson(a[k], b[k], preferA);
    }
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b) && [...a, ...b].length > 0 && [...a, ...b].every((x) => idOf(x) !== null)) {
    const newer = preferA ? a : b;
    const older = preferA ? b : a;
    const byId = new Map<string, Json>();
    for (const x of older) byId.set(idOf(x)!, x);
    for (const x of newer) byId.set(idOf(x)!, x);
    const merged = [...byId.values()];
    // Keep time-ordered logs ordered (activity uses `at`).
    if (merged.every((x) => isObj(x) && typeof x.at === "string")) merged.sort((x, y) => String((x as Record<string, Json>).at).localeCompare(String((y as Record<string, Json>).at)));
    return merged;
  }
  return preferA ? a : b;
}

/** Merge two raw localStorage strings for `key`. Returns the string to keep. */
export function mergeRaw(key: string, local: string, remote: string, localNewer: boolean): string {
  if (local === remote) return local;
  let a: Json, b: Json;
  try {
    a = JSON.parse(local) as Json;
    b = JSON.parse(remote) as Json;
  } catch {
    return localNewer ? local : remote;
  }
  let merged = mergeJson(a, b, localNewer);
  if (key === "cf:activity" && Array.isArray(merged)) merged = merged.slice(-5000);
  return JSON.stringify(merged);
}

/** Small, fast string hash (FNV-1a) for change detection. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + ":" + s.length.toString(36);
}
