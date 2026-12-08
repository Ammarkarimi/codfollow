import type { NextRequest } from "next/server";
import { authed, json, route, writeLimit } from "@/lib/groups/api";
import { deleteChallenge } from "@/lib/groups/repo";
import { ApiError, isEntityId } from "@/lib/groups/validate";

export const runtime = "nodejs";

/** Unpin: the owner, or whoever pinned it. */
export const DELETE = route(async (req: NextRequest, ctx: { params: Promise<{ id: string; challengeId: string }> }) => {
  const { id, challengeId } = await ctx.params;
  if (!isEntityId(id, "g")) throw new ApiError(404, "Group not found");
  if (!isEntityId(challengeId, "c")) throw new ApiError(404, "Challenge not found");
  const { db, user } = await authed(req);
  writeLimit(user.id);
  await deleteChallenge(db, id, user.id, challengeId);
  return json({ ok: true });
});
