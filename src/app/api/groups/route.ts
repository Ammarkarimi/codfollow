import type { NextRequest } from "next/server";
import { authed, json, readBody, route, writeLimit } from "@/lib/groups/api";
import { createGroup, listGroupsForUser } from "@/lib/groups/repo";
import { validateGroupInput } from "@/lib/groups/validate";

export const runtime = "nodejs";

/** Groups I belong to. */
export const GET = route(async (req: NextRequest) => {
  const { db, user } = await authed(req);
  return json({ groups: await listGroupsForUser(db, user.id) });
});

/** Create a group; the creator becomes its owner and gets an 8-character invite code. */
export const POST = route(async (req: NextRequest) => {
  const { db, user } = await authed(req);
  writeLimit(user.id);
  const group = await createGroup(db, user.id, validateGroupInput(await readBody(req)));
  return json({ group }, 201);
});
