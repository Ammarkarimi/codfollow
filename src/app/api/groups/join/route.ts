import type { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { authed, clientIp, json, limit, readBody, route, writeLimit } from "@/lib/groups/api";
import { joinByCode, previewInvite } from "@/lib/groups/repo";
import { ApiError, asObject, normaliseInviteCode } from "@/lib/groups/validate";

export const runtime = "nodejs";

/** Invite preview: name, description and size only. Anyone holding the code may see this much. */
export const GET = route(async (req: NextRequest) => {
  limit(`inv:${clientIp(req)}`, 60, 60_000);
  const code = normaliseInviteCode(req.nextUrl.searchParams.get("code"));
  if (!code) throw new ApiError(400, "Invite codes are 8 letters and digits");
  const preview = await previewInvite(await getDb(), code);
  if (!preview) throw new ApiError(404, "That invite code doesn't match any group. Ask for a fresh link.");
  return json({ group: preview });
});

export const POST = route(async (req: NextRequest) => {
  const { db, user } = await authed(req);
  writeLimit(user.id);
  const code = normaliseInviteCode(asObject(await readBody(req)).code);
  if (!code) throw new ApiError(400, "Invite codes are 8 letters and digits");
  return json(await joinByCode(db, user.id, code));
});
