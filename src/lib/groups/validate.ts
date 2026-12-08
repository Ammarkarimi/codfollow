import type { ActivityKind } from "@/lib/activity";
import { PLATFORMS, sanitizeHandle } from "@/lib/platforms/meta";
import type { Handles, PlatformId } from "@/lib/types";

/** Pure input validation for the groups API. Everything here runs in tests without a server. */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const LIMITS = {
  displayName: 40,
  groupNameMin: 2,
  groupName: 60,
  description: 280,
  membersPerGroup: 50,
  groupsPerUser: 20,
  batch: 200,
  title: 200,
  ref: 500,
  metaKeys: 10,
  metaString: 100,
  challengeTitle: 120,
  activeChallenges: 10,
} as const;

/** Activity kinds mirrored to the server. Failed attempts and tracker adds stay on the device. */
export const SYNC_KINDS = ["sheet_tick", "sheet_untick", "arena_solve", "daily_done", "mock_done", "review"] as const satisfies readonly ActivityKind[];
export type SyncKind = (typeof SYNC_KINDS)[number];
export const isSyncKind = (k: unknown): k is SyncKind => typeof k === "string" && (SYNC_KINDS as readonly string[]).includes(k);

/** Control, zero-width and bidi-override characters: never wanted in names shown to others. */
const CONTROL_CHARS = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069\\ufeff]", "g");

/** Strips control characters, collapses whitespace and enforces length. */
export function cleanText(raw: unknown, field: string, opts: { min?: number; max: number; optional?: boolean }): string {
  if (raw === undefined || raw === null) {
    if (opts.optional) return "";
    throw new ApiError(400, `${field} is required`);
  }
  if (typeof raw !== "string") throw new ApiError(400, `${field} must be text`);
  const s = raw.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
  const min = opts.min ?? (opts.optional ? 0 : 1);
  if (s.length < min) throw new ApiError(400, min <= 1 ? `${field} is required` : `${field} must be at least ${min} characters`);
  if (s.length > opts.max) throw new ApiError(400, `${field} must be at most ${opts.max} characters`);
  return s;
}

export const validateDisplayName = (raw: unknown) => cleanText(raw, "Display name", { max: LIMITS.displayName });

export function validateGroupInput(raw: unknown): { name: string; description: string } {
  const o = asObject(raw);
  return {
    name: cleanText(o.name, "Group name", { min: LIMITS.groupNameMin, max: LIMITS.groupName }),
    description: cleanText(o.description, "Description", { max: LIMITS.description, optional: true }),
  };
}

/** Only known platforms, only handles that pass the same sanitiser as share links. Invalid entries are dropped. */
export function validateHandles(raw: unknown): Handles {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) throw new ApiError(400, "handles must be an object");
  const out: Handles = {};
  for (const p of PLATFORMS) {
    const v = (raw as Record<string, unknown>)[p.id];
    if (typeof v !== "string") continue;
    const h = sanitizeHandle(v);
    if (h) out[p.id as PlatformId] = h;
  }
  return out;
}

export function asObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ApiError(400, "Expected a JSON object");
  return raw as Record<string, unknown>;
}

/* ---------- invite codes and ids ---------- */

/** No 0/O, 1/I/L: codes get read aloud and typed from phones. */
export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_LENGTH = 8;
const INVITE_RE = new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_LENGTH}}$`);

export function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

/** Unbiased: rejection-samples bytes so every symbol is equally likely. */
export function randomString(alphabet: string, length: number, rand: (n: number) => Uint8Array = randomBytes): string {
  const limit = 256 - (256 % alphabet.length);
  let out = "";
  while (out.length < length) {
    for (const byte of rand(length * 2)) {
      if (byte >= limit) continue;
      out += alphabet[byte % alphabet.length];
      if (out.length === length) break;
    }
  }
  return out;
}

export const generateInviteCode = (rand?: (n: number) => Uint8Array) => randomString(INVITE_ALPHABET, INVITE_LENGTH, rand);

const ID_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
export const newId = (prefix: string, length = 12) => `${prefix}_${randomString(ID_ALPHABET, length)}`;

/** 32 random bytes, base64url: the device key. Only its SHA-256 is stored. */
export function newToken(): string {
  const b = randomBytes(32);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const isTokenShape = (t: string) => /^[A-Za-z0-9_-]{40,64}$/.test(t);

/** Accepts "ABCD2345", "abcd-2345", or a full invite link ending in /groups/join/<code>. */
export function normaliseInviteCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.trim();
  const m = /\/groups\/join\/([^/?#\s]+)/i.exec(s);
  if (m) s = decodeURIComponent(m[1]);
  s = s.replace(/[\s-]/g, "").toUpperCase();
  return INVITE_RE.test(s) ? s : null;
}

export const isEntityId = (s: unknown, prefix: string): s is string => typeof s === "string" && new RegExp(`^${prefix}_[a-z0-9]{6,24}$`).test(s);

/* ---------- activity ---------- */

export interface CleanEvent {
  id: string;
  kind: SyncKind;
  ref: string;
  title: string;
  at: string;
  meta: Record<string, string | number | boolean> | null;
}

const EARLIEST = Date.UTC(2015, 0, 1);

/** Accepts problem URLs and "arena:<slug>". */
export function validRef(ref: unknown): ref is string {
  if (typeof ref !== "string" || !ref || ref.length > LIMITS.ref) return false;
  if (ref.startsWith("arena:")) return /^arena:[A-Za-z0-9_-]{1,80}$/.test(ref);
  try {
    const u = new URL(ref);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function cleanMeta(raw: unknown): CleanEvent["meta"] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, string | number | boolean> = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (n >= LIMITS.metaKeys) break;
    if (!/^[A-Za-z0-9_]{1,32}$/.test(k)) continue;
    if (typeof v === "string") out[k] = v.slice(0, LIMITS.metaString);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
    else continue;
    n++;
  }
  return n ? out : null;
}

/** One bad event never sinks a batch: invalid ones are counted and skipped. */
export function validateActivityBatch(raw: unknown, now: number = Date.now()): { events: CleanEvent[]; skipped: number } {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { events?: unknown }).events) ? (raw as { events: unknown[] }).events : null;
  if (!list) throw new ApiError(400, "Expected an array of events");
  if (list.length > LIMITS.batch) throw new ApiError(413, `At most ${LIMITS.batch} events per request`);
  const events: CleanEvent[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const e of list) {
    const ev = e as Record<string, unknown> | null;
    const t = ev && typeof ev.at === "string" ? Date.parse(ev.at) : NaN;
    if (
      !ev ||
      typeof ev.id !== "string" ||
      !/^[A-Za-z0-9_.:-]{1,64}$/.test(ev.id) ||
      seen.has(ev.id) ||
      !isSyncKind(ev.kind) ||
      !validRef(ev.ref) ||
      !Number.isFinite(t) ||
      t < EARLIEST ||
      t > now + 24 * 3600_000
    ) {
      skipped++;
      continue;
    }
    seen.add(ev.id);
    let title = "";
    try {
      title = cleanText(ev.title, "title", { max: 10_000, optional: true }).slice(0, LIMITS.title);
    } catch {
      title = "";
    }
    events.push({ id: ev.id, kind: ev.kind, ref: ev.ref, title, at: new Date(t).toISOString(), meta: cleanMeta(ev.meta) });
  }
  return { events, skipped };
}

/* ---------- challenges ---------- */

export function validateChallenge(raw: unknown, now: number = Date.now()): { url: string; title: string; endsAt: string | null } {
  const o = asObject(raw);
  const url = typeof o.url === "string" ? o.url.trim() : "";
  if (!validRef(url)) throw new ApiError(400, "Enter a problem URL");
  const title = cleanText(o.title, "Title", { max: LIMITS.challengeTitle });
  let endsAt: string | null = null;
  if (o.endsAt !== undefined && o.endsAt !== null && o.endsAt !== "") {
    const t = typeof o.endsAt === "string" ? Date.parse(o.endsAt) : NaN;
    if (!Number.isFinite(t)) throw new ApiError(400, "End date is not a date");
    if (t < now - 60_000) throw new ApiError(400, "End date is in the past");
    if (t > now + 366 * 24 * 3600_000) throw new ApiError(400, "End date must be within a year");
    endsAt = new Date(t).toISOString();
  }
  return { url, title, endsAt };
}
