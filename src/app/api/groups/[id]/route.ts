import type { NextRequest } from "next/server";
import { authed, json, readBody, route, writeLimit, type IdCtx } from "@/lib/groups/api";
import { deleteGroup, updateGroup } from "@/lib/groups/repo";
import { groupDetail } from "@/lib/groups/service";
import { ApiError, isEntityId, validateGroupInput } from "@/lib/groups/validate";

export const runtime = "nodejs";

async function groupId(ctx: IdCtx): Promise<string> {
  const { id } = await ctx.params;
  if (!isEntityId(id, "g")) throw new ApiError(404, "Group not found");
  return id;
}

/** Members only: group, members, points/streak stats and the activity feed. */
export const GET = route(async (req: NextRequest, ctx: IdCtx) => {
  const id = await groupId(ctx);
  const { db, user } = await authed(req);
  return json(await groupDetail(db, id, user.id));
});

/** Owner: rename / edit description. */
export const PATCH = route(async (req: NextRequest, ctx: IdCtx) => {
  const id = await groupId(ctx);
  const { db, user } = await authed(req);
  writeLimit(user.id);
  return json({ group: await updateGroup(db, id, user.id, validateGroupInput(await readBody(req))) });
});

/** Owner: delete the group (members, challenges). Members' own activity stays theirs. */
export const DELETE = route(async (req: NextRequest, ctx: IdCtx) => {
  const id = await groupId(ctx);
  const { db, user } = await authed(req);
  writeLimit(user.id);
  await deleteGroup(db, id, user.id);
  return json({ ok: true });
});
