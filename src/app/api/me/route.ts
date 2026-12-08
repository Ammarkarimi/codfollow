import type { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { authed, clientIp, json, limit, readBody, route, writeLimit } from "@/lib/groups/api";
import { createUser, deleteUser, updateUser } from "@/lib/groups/repo";
import { asObject, validateDisplayName, validateHandles } from "@/lib/groups/validate";

export const runtime = "nodejs";

/** The signed-in group identity (from the Bearer device key). */
export const GET = route(async (req: NextRequest) => {
  const { user } = await authed(req);
  return json({ user });
});

/** Create an anonymous identity: a display name plus optional public handles. No email, no password. */
export const POST = route(async (req: NextRequest) => {
  limit(`id:${clientIp(req)}`, 10, 3600_000);
  const body = asObject(await readBody(req));
  const db = await getDb();
  const { user, token } = await createUser(db, { name: validateDisplayName(body.name), handles: validateHandles(body.handles) });
  return json({ userId: user.id, token, user }, 201);
});

export const PATCH = route(async (req: NextRequest) => {
  const { db, user } = await authed(req);
  writeLimit(user.id);
  const body = asObject(await readBody(req));
  const next = await updateUser(db, user.id, {
    name: body.name !== undefined ? validateDisplayName(body.name) : undefined,
    handles: body.handles !== undefined ? validateHandles(body.handles) : undefined,
  });
  return json({ user: next });
});

/** Leaves every group and deletes the identity and its synced activity. */
export const DELETE = route(async (req: NextRequest) => {
  const { db, user } = await authed(req);
  writeLimit(user.id);
  await deleteUser(db, user.id);
  return json({ ok: true });
});
