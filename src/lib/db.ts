import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";

/**
 * libSQL database for groups. Turso in production (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN),
 * a local SQLite file otherwise. The schema is created idempotently on first use.
 * Server-only: import from route handlers, never from client components.
 */

export const DEFAULT_DB_URL = "file:./data/codfollow.db";

export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    handles_json TEXT NOT NULL DEFAULT '{}',
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    invite_code TEXT NOT NULL UNIQUE,
    owner_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS members (
    group_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at TEXT NOT NULL,
    PRIMARY KEY (group_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS members_by_user ON members (user_id)`,
  `CREATE TABLE IF NOT EXISTS activity (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    ref TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    meta_json TEXT,
    at TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS activity_by_user_at ON activity (user_id, at)`,
  `CREATE INDEX IF NOT EXISTS activity_by_user_kind ON activity (user_id, kind)`,
  `CREATE TABLE IF NOT EXISTS challenges (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    ref TEXT NOT NULL,
    title TEXT NOT NULL,
    set_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    ends_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS challenges_by_group ON challenges (group_id, created_at)`,
  // Public accepted submissions detected from members' handles (LeetCode only exposes the last 20,
  // so they are kept to build up history). Filtered by the member's current handle on read.
  `CREATE TABLE IF NOT EXISTS external_solves (
    user_id TEXT NOT NULL,
    source TEXT NOT NULL,
    handle TEXT NOT NULL,
    ref_key TEXT NOT NULL,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (user_id, source, ref_key)
  )`,
  `CREATE INDEX IF NOT EXISTS external_by_user_at ON external_solves (user_id, at)`,
  // Per-account copy of the browser's progress (sheets, arena, tracker, activity…) so it follows a
  // Google sign-in across devices. One row per localStorage key; value is the raw JSON string.
  `CREATE TABLE IF NOT EXISTS user_state (
    user_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, key)
  )`,
];

export async function openDb(url: string = DEFAULT_DB_URL, authToken?: string): Promise<Client> {
  if (url.startsWith("file:")) {
    const file = url.slice("file:".length);
    if (file && file !== ":memory:") mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const db = createClient({ url, authToken });
  await db.batch(SCHEMA, "write");
  return db;
}

const globalForDb = globalThis as unknown as { __codfollowDb?: Promise<Client> };

/** Memoised per process (and across dev hot reloads). */
export function getDb(): Promise<Client> {
  if (!globalForDb.__codfollowDb) {
    const url = process.env.TURSO_DATABASE_URL || (process.env.VERCEL ? "file:/tmp/codfollow.db" : DEFAULT_DB_URL);
    if (!process.env.TURSO_DATABASE_URL && process.env.VERCEL)
      console.warn("[db] TURSO_DATABASE_URL is not set: using a temporary database that resets on every cold start");
    globalForDb.__codfollowDb = openDb(url, process.env.TURSO_AUTH_TOKEN || undefined).catch((e) => {
      globalForDb.__codfollowDb = undefined;
      throw e;
    });
  }
  return globalForDb.__codfollowDb;
}
