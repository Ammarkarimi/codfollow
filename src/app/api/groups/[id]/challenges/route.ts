import type { NextRequest } from "next/server";
import { authed, json, limit, readBody, route, writeLimit, type IdCtx } from "@/lib/groups/api";
import { createChallenge } from "@/lib/groups/repo";
import { groupChallenges } from "@/lib/groups/service";
import { ApiError, isEntityId, validateChallenge } from "@/lib/groups/validate";

export const runtime = "nodejs";
export const maxDuration = 30;

async function groupId(ctx: IdCtx): Promise<string> {
  const { id } = await ctx.params;
  if (!isEntityId(id, "g")) throw new ApiError(404, "Group not found");
  return id;
}

/** Pinned challenges with who has solved each so far. */
export const GET = route(async (req: NextRequest, ctx: IdCtx) => {
  const id = await groupId(ctx);
  const { db, user } = await authed(req);
  limit(`r:${user.id}`, 120, 60_000);
  return json(await groupChallenges(db, id, user.id));
});

/** Any member pins a problem (URL + title, optional end date). */
export const POST = route(async (req: NextRequest, ctx: IdCtx) => {
  const id = await groupId(ctx);
  const { db, user } = await authed(req);
  writeLimit(user.id);
  return json({ challenge: await createChallenge(db, id, user.id, validateChallenge(await readBody(req))) }, 201);
});
