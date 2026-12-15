import { NextResponse, type NextRequest } from "next/server";
import type { Client } from "@libsql/client";
import { getDb } from "@/lib/db";
import { sessionFrom, ensureUserRow } from "@/lib/auth/server";
import { getUser, userByToken } from "./repo";
import type { PublicUser } from "./types";
import { allow, clientIp } from "@/lib/rate-limit";
import { ApiError } from "./validate";

/** Shared plumbing for the groups route handlers: auth, JSON bodies, errors, rate limits. */

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response>;

export function route<C>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof ApiError) return json({ error: e.message }, e.status);
      console.error("[groups]", e);
      return json({ error: "Something went wrong on our side. Try again in a moment." }, 500);
    }
  };
}

export async function readBody(req: NextRequest, maxBytes = 64 * 1024): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new ApiError(413, "Request too large");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "Body must be JSON");
  }
}

export function bearer(req: NextRequest): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  return m ? m[1] : null;
}

export async function authed(req: NextRequest): Promise<{ db: Client; user: PublicUser }> {
  // A Google session wins; the anonymous device key remains for local development without sign-in.
  const session = await sessionFrom(req);
  if (session) {
    const db = await getDb();
    let user = await getUser(db, session.uid);
    if (!user) {
      await ensureUserRow(db, session);
      user = await getUser(db, session.uid);
    }
    if (!user) throw new ApiError(500, "Could not load your account");
    return { db, user };
  }
  const token = bearer(req);
  if (!token) throw new ApiError(401, "Sign in to continue");
  const db = await getDb();
  const user = await userByToken(db, token);
  if (!user) throw new ApiError(401, "This device key is not recognised");
  return { db, user };
}

/* ---------- rate limits (see lib/rate-limit) ---------- */

export { allow, clientIp };

export function limit(key: string, max: number, windowMs: number): void {
  if (!allow(key, max, windowMs)) throw new ApiError(429, "Too many requests. Slow down a little and try again.");
}

/** Writes: 60 a minute per user. */
export const writeLimit = (userId: string) => limit(`w:${userId}`, 60, 60_000);


export type IdCtx = { params: Promise<{ id: string }> };
