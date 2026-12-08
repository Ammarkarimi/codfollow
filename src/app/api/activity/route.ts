import type { NextRequest } from "next/server";
import { authed, json, limit, readBody, route } from "@/lib/groups/api";
import { insertActivity } from "@/lib/groups/repo";
import { validateActivityBatch } from "@/lib/groups/validate";

export const runtime = "nodejs";

/** Batched, idempotent activity mirror from <ActivitySync/>. Invalid events are skipped, not fatal. */
export const POST = route(async (req: NextRequest) => {
  const { db, user } = await authed(req);
  limit(`a:${user.id}`, 30, 60_000);
  const { events, skipped } = validateActivityBatch(await readBody(req, 256 * 1024));
  const inserted = await insertActivity(db, user.id, events);
  return json({ accepted: events.length, inserted, skipped });
});
