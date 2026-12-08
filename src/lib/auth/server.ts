import type { NextRequest } from "next/server";
import type { Client } from "@libsql/client";
import { authSecret, readSession, SESSION_COOKIE, type SessionPayload } from "./session";

/** Server-side helpers shared by the auth routes, the groups API and progress sync. */

/** Canonical origin for OAuth redirects: AUTH_URL when set, otherwise the request's own origin. */
export function appOrigin(req: NextRequest): string {
  const configured = process.env.AUTH_URL?.trim().replace(/\/+$/, "");
  return configured || req.nextUrl.origin;
}

export function cookieSecure(req: NextRequest): boolean {
  return req.nextUrl.protocol === "https:" || process.env.NODE_ENV === "production";
}

export async function sessionFrom(req: NextRequest): Promise<SessionPayload | null> {
  return readSession(req.cookies.get(SESSION_COOKIE)?.value, authSecret());
}

/**
 * Make sure a signed-in Google user has a users row (groups and sync key off it). The row stores the
 * hashed account id as its id, the display name and an unusable random device-key hash.
 */
export async function ensureUserRow(db: Client, s: { uid: string; name: string }): Promise<void> {
  const unusable = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  await db.execute({
    sql: "INSERT OR IGNORE INTO users (id, name, handles_json, token_hash, created_at) VALUES (?, ?, '{}', ?, ?)",
    args: [s.uid, s.name.slice(0, 40), `google:${unusable}`, new Date().toISOString()],
  });
}
