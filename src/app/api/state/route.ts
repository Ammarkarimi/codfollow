import type { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { ensureUserRow, sessionFrom } from "@/lib/auth/server";
import { json, limit, readBody, route } from "@/lib/groups/api";
import { ApiError } from "@/lib/groups/validate";
import { isSyncedKey, MAX_KEYS, MAX_VALUE_BYTES } from "@/lib/sync/keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Per-account progress copy. Needs a Google session (not the anonymous device key). */
async function session(req: NextRequest) {
  const s = await sessionFrom(req);
  if (!s) throw new ApiError(401, "Sign in to sync your progress");
  return s;
}

/** GET → { state: { [key]: { value, updatedAt } } }, or only keys changed after ?since=<ms>. */
export const GET = route(async (req: NextRequest) => {
  const s = await session(req);
  limit(`state-r:${s.uid}`, 120, 60_000);
  const since = Number(req.nextUrl.searchParams.get("since") ?? 0) || 0;
  const db = await getDb();
  const rs = await db.execute({ sql: "SELECT key, value, updated_at FROM user_state WHERE user_id = ? AND updated_at > ?", args: [s.uid, since] });
  const state: Record<string, { value: string; updatedAt: number }> = {};
  for (const r of rs.rows) state[String(r.key)] = { value: String(r.value), updatedAt: Number(r.updated_at) };
  return json({ state, now: Date.now() });
});

/** PUT { items: [{ key, value, updatedAt }] }. Last writer wins per key (the client merges first). */
export const PUT = route(async (req: NextRequest) => {
  const s = await session(req);
  limit(`state-w:${s.uid}`, 60, 60_000);
  const body = (await readBody(req, 4 * 1024 * 1024)) as { items?: unknown };
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MAX_KEYS) throw new ApiError(400, "Expected 1 to 400 items");
  const items = body.items.map((it) => {
    const { key, value, updatedAt } = (it ?? {}) as { key?: unknown; value?: unknown; updatedAt?: unknown };
    if (typeof key !== "string" || !isSyncedKey(key)) throw new ApiError(400, `Key not synced: ${String(key).slice(0, 60)}`);
    if (typeof value !== "string" || value.length > MAX_VALUE_BYTES) throw new ApiError(413, `Value too large for ${key}`);
    const at = typeof updatedAt === "number" && Number.isFinite(updatedAt) ? Math.min(updatedAt, Date.now() + 60_000) : Date.now();
    return { key, value, at };
  });
  const db = await getDb();
  await ensureUserRow(db, s);
  const count = await db.execute({ sql: "SELECT COUNT(*) AS n FROM user_state WHERE user_id = ?", args: [s.uid] });
  if (Number(count.rows[0]?.n ?? 0) + items.length > MAX_KEYS * 2) throw new ApiError(413, "Too many saved keys");
  await db.batch(
    items.map((it) => ({
      sql: `INSERT INTO user_state (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)
            ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            WHERE excluded.updated_at >= user_state.updated_at`,
      args: [s.uid, it.key, it.value, it.at],
    })),
    "write",
  );
  return json({ ok: true, saved: items.length });
});
