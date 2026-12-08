import type { NextRequest } from "next/server";
import { authed, json, route, writeLimit, type IdCtx } from "@/lib/groups/api";
import { regenerateInvite } from "@/lib/groups/repo";
import { ApiError, isEntityId } from "@/lib/groups/validate";

export const runtime = "nodejs";

/** Owner: issue a new invite code. The old link stops working immediately. */
export const POST = route(async (req: NextRequest, ctx: IdCtx) => {
  const { id } = await ctx.params;
  if (!isEntityId(id, "g")) throw new ApiError(404, "Group not found");
  const { db, user } = await authed(req);
  writeLimit(user.id);
  return json({ inviteCode: await regenerateInvite(db, id, user.id) });
});
