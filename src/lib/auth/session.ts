/**
 * Signed session cookies (HMAC-SHA256 over a small JSON payload) using Web Crypto, so the same code
 * runs in the proxy, route handlers and tests. No database lookup is needed to check a session.
 *
 * Cookie value: base64url(JSON payload) + "." + base64url(signature)
 */

export const SESSION_COOKIE = "cf_session";
export const OAUTH_COOKIE = "cf_oauth";
export const SESSION_MAX_AGE = 30 * 24 * 3600; // seconds

export interface SessionUser {
  /** Stable CodFollow user id derived from the Google account id (never the raw id). */
  uid: string;
  name: string;
  picture?: string;
}

export interface SessionPayload extends SessionUser {
  iat: number;
  exp: number;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const keyCache = new Map<string, Promise<CryptoKey>>();
function hmacKey(secret: string): Promise<CryptoKey> {
  let k = keyCache.get(secret);
  if (!k) {
    k = crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    keyCache.set(secret, k);
  }
  return k;
}

/** Sign any JSON-serialisable value. */
export async function signValue(value: unknown, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(value)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

/** Verify and decode a value produced by signValue; null when tampered or malformed. */
export async function verifyValue<T>(token: string | undefined | null, secret: string): Promise<T | null> {
  if (!token || token.length > 8192) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const body = token.slice(0, dot);
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64url(token.slice(dot + 1)) as BufferSource, enc.encode(body));
    if (!ok) return null;
    return JSON.parse(dec.decode(fromB64url(body))) as T;
  } catch {
    return null;
  }
}

export async function createSession(user: SessionUser, secret: string, now = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000);
  const payload: SessionPayload = { uid: user.uid, name: user.name, ...(user.picture ? { picture: user.picture } : {}), iat, exp: iat + SESSION_MAX_AGE };
  return signValue(payload, secret);
}

export async function readSession(token: string | undefined | null, secret: string | null, now = Date.now()): Promise<SessionPayload | null> {
  if (!secret) return null;
  const p = await verifyValue<SessionPayload>(token, secret);
  if (!p || typeof p.uid !== "string" || typeof p.exp !== "number") return null;
  if (p.exp * 1000 <= now) return null;
  return p;
}

const DEV_SECRET = "codfollow-dev-secret-do-not-use-in-production";

/** AUTH_SECRET in production; a fixed development secret locally so sign-in can be tried without setup. */
export function authSecret(): string | null {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 16) return s;
  return process.env.NODE_ENV === "production" ? null : DEV_SECRET;
}

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
}

export function googleConfig(): GoogleConfig | null {
  const clientId = process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/**
 * Sign-in is enforced when Google is configured (always the case in production once the variables
 * are set). Locally, without Google credentials, the app stays open unless AUTH_REQUIRED=1.
 */
export function authRequired(): boolean {
  if (process.env.AUTH_REQUIRED === "0") return false;
  if (process.env.AUTH_REQUIRED === "1") return true;
  return process.env.NODE_ENV === "production" || !!googleConfig();
}

/** Only same-site relative paths are allowed as post-login destinations. */
export function safeNext(next: string | null | undefined, fallback = "/today"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (next.startsWith("/api/") || next.startsWith("/signin")) return fallback;
  return next.slice(0, 1000);
}

/** CodFollow user id for a Google account: a hash, so the raw Google id is never stored or exposed. */
export async function userIdForGoogle(sub: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`google:${sub}`)));
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  let id = "";
  for (let i = 0; i < 16; i++) id += alphabet[digest[i] % alphabet.length];
  return `u_${id}`;
}
