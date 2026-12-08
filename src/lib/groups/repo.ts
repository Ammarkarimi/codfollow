import { createHash } from "node:crypto";
import type { Client, InStatement, Row } from "@libsql/client";
import type { Handles } from "@/lib/types";
import { refInfo, type ActivityLike, type Solve } from "./solved";
import type { GroupInfo, GroupMember, GroupSummary, InvitePreview, PublicUser, Role } from "./types";
import { ApiError, generateInviteCode, isTokenShape, LIMITS, newId, newToken, validateHandles, type CleanEvent } from "./validate";

/**
 * Data access for groups. Every query is parameterised; functions take the client so tests can
 * run them against a temporary database. Authorisation checks live here, next to the writes.
 */

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const nowIso = () => new Date().toISOString();
const qs = (n: number) => Array.from({ length: n }, () => "?").join(", ");

function parseHandles(json: unknown): Handles {
  try {
    return validateHandles(JSON.parse(s(json) || "{}"));
  } catch {
    return {};
  }
}

const toUser = (r: Row): PublicUser => ({ id: s(r.id), name: s(r.name), handles: parseHandles(r.handles_json), createdAt: s(r.created_at) });
const toGroup = (r: Row): GroupInfo => ({
  id: s(r.id),
  name: s(r.name),
  description: s(r.description),
  inviteCode: s(r.invite_code),
  ownerId: s(r.owner_id),
  createdAt: s(r.created_at),
});

const isUniqueViolation = (e: unknown) => /UNIQUE constraint failed/i.test(String((e as Error)?.message ?? e));

/* ---------- users ---------- */

export async function createUser(db: Client, input: { name: string; handles: Handles }): Promise<{ user: PublicUser; token: string }> {
  const token = newToken();
  const user: PublicUser = { id: newId("u"), name: input.name, handles: input.handles, createdAt: nowIso() };
  await db.execute({
    sql: "INSERT INTO users (id, name, handles_json, token_hash, created_at) VALUES (?, ?, ?, ?, ?)",
    args: [user.id, user.name, JSON.stringify(user.handles), hashToken(token), user.createdAt],
  });
  return { user, token };
}

export async function userByToken(db: Client, token: string): Promise<PublicUser | null> {
  if (!isTokenShape(token)) return null;
  const rs = await db.execute({ sql: "SELECT id, name, handles_json, created_at FROM users WHERE token_hash = ?", args: [hashToken(token)] });
  return rs.rows[0] ? toUser(rs.rows[0]) : null;
}

export async function getUser(db: Client, id: string): Promise<PublicUser | null> {
  const rs = await db.execute({ sql: "SELECT id, name, handles_json, created_at FROM users WHERE id = ?", args: [id] });
  return rs.rows[0] ? toUser(rs.rows[0]) : null;
}

export async function updateUser(db: Client, id: string, patch: { name?: string; handles?: Handles }): Promise<PublicUser> {
  if (patch.name !== undefined) await db.execute({ sql: "UPDATE users SET name = ? WHERE id = ?", args: [patch.name, id] });
  if (patch.handles !== undefined) await db.execute({ sql: "UPDATE users SET handles_json = ? WHERE id = ?", args: [JSON.stringify(patch.handles), id] });
  const user = await getUser(db, id);
  if (!user) throw new ApiError(404, "User not found");
  return user;
}

/** Leaves every group (handing ownership on), then removes the user's activity and profile. */
export async function deleteUser(db: Client, id: string): Promise<void> {
  const rs = await db.execute({ sql: "SELECT group_id FROM members WHERE user_id = ?", args: [id] });
  for (const r of rs.rows) await leaveGroup(db, s(r.group_id), id);
  await db.batch(
    [
      { sql: "DELETE FROM activity WHERE user_id = ?", args: [id] },
      { sql: "DELETE FROM external_solves WHERE user_id = ?", args: [id] },
      { sql: "DELETE FROM users WHERE id = ?", args: [id] },
    ],
    "write",
  );
}

/* ---------- groups ---------- */

async function countGroupsOf(db: Client, userId: string): Promise<number> {
  const rs = await db.execute({ sql: "SELECT COUNT(*) AS n FROM members WHERE user_id = ?", args: [userId] });
  return Number(rs.rows[0]?.n ?? 0);
}

export async function createGroup(db: Client, userId: string, input: { name: string; description: string }): Promise<GroupInfo> {
  if ((await countGroupsOf(db, userId)) >= LIMITS.groupsPerUser) throw new ApiError(409, `You can be in at most ${LIMITS.groupsPerUser} groups. Leave one first.`);
  for (let attempt = 0; attempt < 5; attempt++) {
    const g: GroupInfo = { id: newId("g", 10), name: input.name, description: input.description, inviteCode: generateInviteCode(), ownerId: userId, createdAt: nowIso() };
    try {
      await db.batch(
        [
          { sql: "INSERT INTO groups (id, name, description, invite_code, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?)", args: [g.id, g.name, g.description, g.inviteCode, g.ownerId, g.createdAt] },
          { sql: "INSERT INTO members (group_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)", args: [g.id, userId, g.createdAt] },
        ],
        "write",
      );
      return g;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new ApiError(500, "Could not create a unique invite code, try again");
}

export async function listGroupsForUser(db: Client, userId: string): Promise<GroupSummary[]> {
  const rs = await db.execute({
    sql: `SELECT g.id, g.name, g.description, g.invite_code, g.owner_id, g.created_at, m.role,
            (SELECT COUNT(*) FROM members m2 WHERE m2.group_id = g.id) AS member_count
          FROM members m JOIN groups g ON g.id = m.group_id
          WHERE m.user_id = ? ORDER BY m.joined_at DESC`,
    args: [userId],
  });
  return rs.rows.map((r) => ({ ...toGroup(r), role: s(r.role) as Role, memberCount: Number(r.member_count) }));
}

/** Non-members get the same 404 as a missing group, so ids cannot be probed. */
export async function requireMember(db: Client, groupId: string, userId: string): Promise<{ group: GroupInfo; role: Role }> {
  const rs = await db.execute({
    sql: "SELECT g.id, g.name, g.description, g.invite_code, g.owner_id, g.created_at, m.role FROM groups g JOIN members m ON m.group_id = g.id AND m.user_id = ? WHERE g.id = ?",
    args: [userId, groupId],
  });
  const r = rs.rows[0];
  if (!r) throw new ApiError(404, "Group not found");
  return { group: toGroup(r), role: s(r.role) as Role };
}

export async function requireOwner(db: Client, groupId: string, userId: string): Promise<GroupInfo> {
  const { group, role } = await requireMember(db, groupId, userId);
  if (role !== "owner") throw new ApiError(403, "Only the group owner can do that");
  return group;
}

export async function listMembers(db: Client, groupId: string): Promise<GroupMember[]> {
  const rs = await db.execute({
    sql: "SELECT u.id, u.name, u.handles_json, m.role, m.joined_at FROM members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? ORDER BY m.joined_at, u.id",
    args: [groupId],
  });
  return rs.rows.map((r) => ({ id: s(r.id), name: s(r.name), handles: parseHandles(r.handles_json), role: s(r.role) as Role, joinedAt: s(r.joined_at) }));
}

export async function previewInvite(db: Client, code: string): Promise<InvitePreview | null> {
  const rs = await db.execute({
    sql: "SELECT g.id, g.name, g.description, (SELECT COUNT(*) FROM members m WHERE m.group_id = g.id) AS n FROM groups g WHERE g.invite_code = ?",
    args: [code],
  });
  const r = rs.rows[0];
  if (!r) return null;
  const n = Number(r.n);
  return { id: s(r.id), name: s(r.name), description: s(r.description), memberCount: n, full: n >= LIMITS.membersPerGroup };
}

/** Idempotent. Both limits are checked inside the insert itself, so concurrent joins cannot overshoot. */
export async function joinByCode(db: Client, userId: string, code: string): Promise<{ groupId: string; alreadyMember: boolean }> {
  const g = await db.execute({ sql: "SELECT id FROM groups WHERE invite_code = ?", args: [code] });
  const groupId = g.rows[0] ? s(g.rows[0].id) : null;
  if (!groupId) throw new ApiError(404, "That invite code doesn't match any group. Ask for a fresh link.");
  const rs = await db.execute({
    sql: `INSERT OR IGNORE INTO members (group_id, user_id, role, joined_at)
          SELECT ?, ?, 'member', ?
          WHERE (SELECT COUNT(*) FROM members WHERE group_id = ?) < ?
            AND (SELECT COUNT(*) FROM members WHERE user_id = ?) < ?`,
    args: [groupId, userId, nowIso(), groupId, LIMITS.membersPerGroup, userId, LIMITS.groupsPerUser],
  });
  if (rs.rowsAffected > 0) return { groupId, alreadyMember: false };
  const member = await db.execute({ sql: "SELECT 1 FROM members WHERE group_id = ? AND user_id = ?", args: [groupId, userId] });
  if (member.rows.length) return { groupId, alreadyMember: true };
  if ((await countGroupsOf(db, userId)) >= LIMITS.groupsPerUser) throw new ApiError(409, `You can be in at most ${LIMITS.groupsPerUser} groups. Leave one first.`);
  throw new ApiError(409, `This group is full (${LIMITS.membersPerGroup} members)`);
}

function deleteGroupStatements(groupId: string): InStatement[] {
  return [
    { sql: "DELETE FROM challenges WHERE group_id = ?", args: [groupId] },
    { sql: "DELETE FROM members WHERE group_id = ?", args: [groupId] },
    { sql: "DELETE FROM groups WHERE id = ?", args: [groupId] },
  ];
}

/** An owner leaving hands the group to the longest-standing member; the last member leaving deletes it. */
export async function leaveGroup(db: Client, groupId: string, userId: string): Promise<{ deleted: boolean; newOwnerId?: string }> {
  const { role } = await requireMember(db, groupId, userId);
  if (role !== "owner") {
    await db.execute({ sql: "DELETE FROM members WHERE group_id = ? AND user_id = ?", args: [groupId, userId] });
    return { deleted: false };
  }
  const next = await db.execute({
    sql: "SELECT user_id FROM members WHERE group_id = ? AND user_id != ? ORDER BY joined_at, user_id LIMIT 1",
    args: [groupId, userId],
  });
  const heir = next.rows[0] ? s(next.rows[0].user_id) : null;
  if (!heir) {
    await db.batch(deleteGroupStatements(groupId), "write");
    return { deleted: true };
  }
  await db.batch(
    [
      { sql: "DELETE FROM members WHERE group_id = ? AND user_id = ?", args: [groupId, userId] },
      { sql: "UPDATE members SET role = 'owner' WHERE group_id = ? AND user_id = ?", args: [groupId, heir] },
      { sql: "UPDATE groups SET owner_id = ? WHERE id = ?", args: [heir, groupId] },
    ],
    "write",
  );
  return { deleted: false, newOwnerId: heir };
}

export async function removeMember(db: Client, groupId: string, ownerId: string, targetId: string): Promise<void> {
  await requireOwner(db, groupId, ownerId);
  if (targetId === ownerId) throw new ApiError(400, "Owners leave from Settings; they can't remove themselves");
  const rs = await db.execute({ sql: "DELETE FROM members WHERE group_id = ? AND user_id = ?", args: [groupId, targetId] });
  if (!rs.rowsAffected) throw new ApiError(404, "That person isn't in this group");
}

export async function regenerateInvite(db: Client, groupId: string, ownerId: string): Promise<string> {
  await requireOwner(db, groupId, ownerId);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateInviteCode();
    try {
      await db.execute({ sql: "UPDATE groups SET invite_code = ? WHERE id = ?", args: [code, groupId] });
      return code;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new ApiError(500, "Could not create a unique invite code, try again");
}

export async function updateGroup(db: Client, groupId: string, ownerId: string, input: { name: string; description: string }): Promise<GroupInfo> {
  const g = await requireOwner(db, groupId, ownerId);
  await db.execute({ sql: "UPDATE groups SET name = ?, description = ? WHERE id = ?", args: [input.name, input.description, groupId] });
  return { ...g, ...input };
}

export async function deleteGroup(db: Client, groupId: string, ownerId: string): Promise<void> {
  await requireOwner(db, groupId, ownerId);
  await db.batch(deleteGroupStatements(groupId), "write");
}

/* ---------- activity ---------- */

/** Idempotent on (user, event id): retries and backfills never double count. Returns how many were new. */
export async function insertActivity(db: Client, userId: string, events: CleanEvent[]): Promise<number> {
  if (!events.length) return 0;
  const results = await db.batch(
    events.map((e) => ({
      sql: "INSERT OR IGNORE INTO activity (id, user_id, kind, ref, title, meta_json, at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      args: [e.id, userId, e.kind, e.ref, e.title, e.meta ? JSON.stringify(e.meta) : null, e.at],
    })),
    "write",
  );
  return results.reduce((n, r) => n + r.rowsAffected, 0);
}

function parseMeta(raw: unknown): ActivityLike["meta"] {
  if (raw === null || raw === undefined) return null;
  try {
    const v = JSON.parse(String(raw));
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export async function memberActivity(db: Client, userIds: string[], opts: { kinds?: readonly string[]; since?: string; limit?: number } = {}): Promise<ActivityLike[]> {
  if (!userIds.length) return [];
  const where = [`user_id IN (${qs(userIds.length)})`];
  const args: (string | number)[] = [...userIds];
  if (opts.kinds?.length) {
    where.push(`kind IN (${qs(opts.kinds.length)})`);
    args.push(...opts.kinds);
  }
  if (opts.since) {
    where.push("at >= ?");
    args.push(opts.since);
  }
  args.push(opts.limit ?? 50_000);
  const rs = await db.execute({ sql: `SELECT user_id, kind, ref, title, meta_json, at FROM activity WHERE ${where.join(" AND ")} ORDER BY at DESC LIMIT ?`, args });
  return rs.rows.map((r) => ({ userId: s(r.user_id), kind: s(r.kind), ref: s(r.ref), title: s(r.title), at: s(r.at), meta: parseMeta(r.meta_json) }));
}

/* ---------- auto-detected public solves ---------- */

export async function upsertExternalSolves(db: Client, userId: string, source: "leetcode" | "codeforces", handle: string, solves: Solve[]): Promise<void> {
  if (!solves.length) return;
  await db.batch(
    solves.map((x) => ({
      sql: `INSERT INTO external_solves (user_id, source, handle, ref_key, url, title, at) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (user_id, source, ref_key) DO UPDATE SET
              at = CASE WHEN lower(external_solves.handle) = lower(excluded.handle) AND external_solves.at < excluded.at THEN external_solves.at ELSE excluded.at END,
              handle = excluded.handle, url = excluded.url, title = excluded.title`,
      args: [userId, source, handle, x.key, x.url, x.title, x.at ?? nowIso()],
    })),
    "write",
  );
}

/** Stored solves for each member's current handle on that source. */
export async function storedExternalSolves(db: Client, members: { id: string; handles: Handles }[], source: "leetcode" | "codeforces"): Promise<Solve[]> {
  const handleOf = new Map(members.filter((m) => m.handles[source]).map((m) => [m.id, m.handles[source]!.toLowerCase()]));
  if (!handleOf.size) return [];
  const ids = [...handleOf.keys()];
  const rs = await db.execute({
    sql: `SELECT user_id, handle, ref_key, url, title, at FROM external_solves WHERE source = ? AND user_id IN (${qs(ids.length)})`,
    args: [source, ...ids],
  });
  return rs.rows
    .filter((r) => handleOf.get(s(r.user_id)) === s(r.handle).toLowerCase())
    .map((r) => ({ userId: s(r.user_id), key: s(r.ref_key), url: s(r.url), title: s(r.title), at: s(r.at), source }));
}

/* ---------- challenges ---------- */

export interface ChallengeRow {
  id: string;
  groupId: string;
  url: string;
  title: string;
  setBy: string;
  createdAt: string;
  endsAt: string | null;
}

const toChallenge = (r: Row): ChallengeRow => ({
  id: s(r.id),
  groupId: s(r.group_id),
  url: s(r.ref),
  title: s(r.title),
  setBy: s(r.set_by),
  createdAt: s(r.created_at),
  endsAt: r.ends_at === null || r.ends_at === undefined ? null : s(r.ends_at),
});

export async function listChallenges(db: Client, groupId: string, limit = 50): Promise<ChallengeRow[]> {
  const rs = await db.execute({
    sql: "SELECT id, group_id, ref, title, set_by, created_at, ends_at FROM challenges WHERE group_id = ? ORDER BY created_at DESC LIMIT ?",
    args: [groupId, limit],
  });
  return rs.rows.map(toChallenge);
}

export async function createChallenge(db: Client, groupId: string, userId: string, input: { url: string; title: string; endsAt: string | null }): Promise<ChallengeRow> {
  await requireMember(db, groupId, userId);
  const now = nowIso();
  const active = await db.execute({
    sql: "SELECT COUNT(*) AS n FROM challenges WHERE group_id = ? AND (ends_at IS NULL OR ends_at > ?)",
    args: [groupId, now],
  });
  if (Number(active.rows[0]?.n ?? 0) >= LIMITS.activeChallenges) throw new ApiError(409, `At most ${LIMITS.activeChallenges} open challenges at a time. Remove one first.`);
  // Stored as a ref (canonical URL or "arena:<slug>") so it matches activity and platform data.
  const url = input.url.startsWith("arena:") ? input.url : (refInfo(input.url)?.url ?? input.url);
  const c: ChallengeRow = { id: newId("c", 10), groupId, url, title: input.title, setBy: userId, createdAt: now, endsAt: input.endsAt };
  await db.execute({
    sql: "INSERT INTO challenges (id, group_id, ref, title, set_by, created_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [c.id, groupId, c.url, c.title, userId, now, c.endsAt],
  });
  return c;
}

/** Whoever pinned it, or the owner, can unpin. */
export async function deleteChallenge(db: Client, groupId: string, userId: string, challengeId: string): Promise<void> {
  const { role } = await requireMember(db, groupId, userId);
  const rs = await db.execute({ sql: "SELECT set_by FROM challenges WHERE id = ? AND group_id = ?", args: [challengeId, groupId] });
  if (!rs.rows[0]) throw new ApiError(404, "Challenge not found");
  if (role !== "owner" && s(rs.rows[0].set_by) !== userId) throw new ApiError(403, "Only the owner or whoever pinned it can remove a challenge");
  await db.execute({ sql: "DELETE FROM challenges WHERE id = ? AND group_id = ?", args: [challengeId, groupId] });
}
