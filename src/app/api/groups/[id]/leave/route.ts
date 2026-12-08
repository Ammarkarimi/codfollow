import type { NextRequest } from "next/server";
import { authed, json, route, writeLimit, type IdCtx } from "@/lib/groups/api";
import { leaveGroup } from "@/lib/groups/repo";
import { ApiError, isEntityId } from "@/lib/groups/validate";

export const runtime = "nodejs";

/** Anyone: leave. An owner hands over to the longest-standing member; the last one out deletes the group. */
export const POST = route(async (req: NextRequest, ctx: IdCtx) => {
  const { id } = await ctx.params;
  if (!isEntityId(id, "g")) throw new ApiError(404, "Group not found");
  const { db, user } = await authed(req);
  writeLimit(user.id);
  return json(await leaveGroup(db, id, user.id));
});
