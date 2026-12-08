import type { NextRequest } from "next/server";
import { authed, json, limit, route } from "@/lib/groups/api";
import { sheetMatrix } from "@/lib/groups/service";
import { ApiError, isEntityId } from "@/lib/groups/validate";

export const runtime = "nodejs";
export const maxDuration = 30;

/** A built-in sheet's problems with, for each, the members who solved it (activity + public profiles). */
export const GET = route(async (req: NextRequest, ctx: { params: Promise<{ id: string; sheetId: string }> }) => {
  const { id, sheetId } = await ctx.params;
  if (!isEntityId(id, "g")) throw new ApiError(404, "Group not found");
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(sheetId)) throw new ApiError(404, "Sheet not found");
  const { db, user } = await authed(req);
  limit(`r:${user.id}`, 120, 60_000);
  return json(await sheetMatrix(db, id, user.id, sheetId));
});
