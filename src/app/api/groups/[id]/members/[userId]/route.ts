import type { NextRequest } from "next/server";
import { authed, json, route, writeLimit } from "@/lib/groups/api";
import { removeMember } from "@/lib/groups/repo";
import { ApiError, isEntityId } from "@/lib/groups/validate";

export const runtime = "nodejs";

/** Owner: remove a member. */
export const DELETE = route(async (req: NextRequest, ctx: { params: Promise<{ id: string; userId: string }> }) => {
  const { id, userId } = await ctx.params;
  if (!isEntityId(id, "g")) throw new ApiError(404, "Group not found");
  if (!isEntityId(userId, "u")) throw new ApiError(404, "That person isn't in this group");
  const { db, user } = await authed(req);
  writeLimit(user.id);
  await removeMember(db, id, user.id, userId);
  return json({ ok: true });
});
