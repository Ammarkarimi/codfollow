import type { NextRequest } from "next/server";
import { authed, json, limit, route, type IdCtx } from "@/lib/groups/api";
import { everythingMatrix } from "@/lib/groups/service";
import { ApiError, isEntityId } from "@/lib/groups/validate";

export const runtime = "nodejs";
export const maxDuration = 30;

/** "Everything": problems any member solved in the last ?days= (7, 30, 90, 365), most-solved first. */
export const GET = route(async (req: NextRequest, ctx: IdCtx) => {
  const { id } = await ctx.params;
  if (!isEntityId(id, "g")) throw new ApiError(404, "Group not found");
  const { db, user } = await authed(req);
  limit(`r:${user.id}`, 120, 60_000);
  return json(await everythingMatrix(db, id, user.id, Number(req.nextUrl.searchParams.get("days") ?? 30)));
});
