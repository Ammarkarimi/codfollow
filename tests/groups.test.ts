import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "@libsql/client";
import { openDb } from "@/lib/db";
import { buildFeed } from "@/lib/groups/feed";
import { activeDays, arenaPoints, awardsFromActivity, currentStreak, leaderboard, memberStats, weekStart } from "@/lib/groups/points";
import * as repo from "@/lib/groups/repo";
import { groupDetail, sheetMatrix } from "@/lib/groups/service";
import { cfSolves, lcSolves, mergeSolves, problemKey, recentRows, recommendations, refInfo, solvesFromActivity, type ActivityLike } from "@/lib/groups/solved";
import {
  ApiError,
  cleanText,
  generateInviteCode,
  INVITE_ALPHABET,
  LIMITS,
  normaliseInviteCode,
  randomString,
  validateActivityBatch,
  validateChallenge,
  validateGroupInput,
  validateHandles,
} from "@/lib/groups/validate";

const ev = (userId: string, kind: string, ref: string, at: string, extra: Partial<ActivityLike> = {}): ActivityLike => ({ userId, kind, ref, title: extra.title ?? "", at, meta: extra.meta });

/* ---------------- URL normalisation ---------------- */

describe("problem keys", () => {
  it("matches the same LeetCode problem across URL shapes and sources", () => {
    const keys = [
      "https://leetcode.com/problems/two-sum/",
      "https://leetcode.com/problems/two-sum/description/",
      "https://www.leetcode.com/problems/Two-Sum",
      "https://leetcode.cn/problems/two-sum/solutions/",
    ].map(problemKey);
    expect(new Set(keys)).toEqual(new Set(["leetcode:two-sum"]));
    expect(lcSolves("u", [{ title: "Two Sum", titleSlug: "two-sum", timestamp: "1700000000" }])[0].key).toBe("leetcode:two-sum");
  });

  it("matches Codeforces contest and problemset URLs and the API's problems", () => {
    expect(problemKey("https://codeforces.com/contest/1850/problem/a")).toBe(problemKey("https://codeforces.com/problemset/problem/1850/A"));
    const [s] = cfSolves("u", [{ creationTimeSeconds: 1, verdict: "OK", problem: { contestId: 1850, index: "A", name: "To My Critics" } }]);
    expect(s.key).toBe(problemKey("https://codeforces.com/contest/1850/problem/A"));
    expect(s.url).toBe("https://codeforces.com/problemset/problem/1850/A");
  });

  it("handles arena refs and rejects junk", () => {
    expect(refInfo("arena:two-sum")).toMatchObject({ key: "arena:two-sum", url: "/arena/two-sum" });
    expect(refInfo("arena:../../etc")).toBeNull();
    expect(problemKey("not a url")).toBeNull();
  });
});

/* ---------------- solved map ---------------- */

describe("solvesFromActivity", () => {
  const url = "https://leetcode.com/problems/two-sum/";
  it("a later untick in the same sheet cancels the tick; order is by time, not input", () => {
    const out = solvesFromActivity([ev("a", "sheet_untick", url, "2026-01-02T00:00:00.000Z", { meta: { sheetId: "s1" } }), ev("a", "sheet_tick", url, "2026-01-01T00:00:00.000Z", { meta: { sheetId: "s1" } })]);
    expect(out).toEqual([]);
  });

  it("re-tick after untick counts, dated by the tick that stuck", () => {
    const out = solvesFromActivity([
      ev("a", "sheet_tick", url, "2026-01-01T00:00:00.000Z", { meta: { sheetId: "s1" } }),
      ev("a", "sheet_untick", url, "2026-01-02T00:00:00.000Z", { meta: { sheetId: "s1" } }),
      ev("a", "sheet_tick", url, "2026-01-03T00:00:00.000Z", { meta: { sheetId: "s1" } }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].at).toBe("2026-01-03T00:00:00.000Z");
  });

  it("an untick in one sheet leaves a tick in another; an untick without sheetId clears all", () => {
    const base = [
      ev("a", "sheet_tick", url, "2026-01-01T00:00:00.000Z", { meta: { sheetId: "s1" } }),
      ev("a", "sheet_tick", "https://leetcode.com/problems/two-sum/description/", "2026-01-01T01:00:00.000Z", { meta: { sheetId: "s2" } }),
      ev("a", "sheet_untick", url, "2026-01-02T00:00:00.000Z", { meta: { sheetId: "s2" } }),
    ];
    expect(solvesFromActivity(base)).toHaveLength(1);
    expect(solvesFromActivity([...base, ev("a", "sheet_untick", url, "2026-01-03T00:00:00.000Z")])).toEqual([]);
  });

  it("same-timestamp tick then untick keeps input order", () => {
    const t = "2026-01-01T00:00:00.000Z";
    expect(solvesFromActivity([ev("a", "sheet_tick", url, t), ev("a", "sheet_untick", url, t)])).toEqual([]);
    expect(solvesFromActivity([ev("a", "sheet_untick", url, t), ev("a", "sheet_tick", url, t)])).toHaveLength(1);
  });

  it("arena solves and daily challenges are permanent", () => {
    const out = solvesFromActivity([ev("a", "arena_solve", "arena:two-sum", "2026-01-01T00:00:00.000Z"), ev("a", "sheet_untick", "arena:two-sum", "2026-01-02T00:00:00.000Z"), ev("b", "daily_done", url, "2026-01-05T00:00:00.000Z")]);
    expect(out.map((s) => `${s.userId}:${s.key}`).sort()).toEqual(["a:arena:two-sum", "b:leetcode:two-sum"]);
  });
});

describe("mergeSolves", () => {
  const tick = solvesFromActivity([ev("a", "sheet_tick", "https://leetcode.com/problems/two-sum/description/", "2026-02-01T00:00:00.000Z", { title: "Two Sum" })]);
  const lcA = lcSolves("a", [{ title: "Two Sum", titleSlug: "two-sum", timestamp: String(Date.parse("2026-01-15T00:00:00Z") / 1000) }]);
  const lcB = lcSolves("b", [{ title: "Two Sum", titleSlug: "two-sum", timestamp: String(Date.parse("2026-03-01T00:00:00Z") / 1000) }]);
  const cfC = cfSolves("c", [
    { creationTimeSeconds: Date.parse("2026-02-10T00:00:00Z") / 1000, verdict: "WRONG_ANSWER", problem: { contestId: 4, index: "A", name: "Watermelon" } },
    { creationTimeSeconds: Date.parse("2026-02-11T00:00:00Z") / 1000, verdict: "OK", problem: { contestId: 4, index: "A", name: "Watermelon" } },
    { creationTimeSeconds: Date.parse("2026-02-12T00:00:00Z") / 1000, verdict: "OK", problem: { contestId: 4, index: "A", name: "Watermelon" } },
    { creationTimeSeconds: 1, verdict: "OK", problem: { contestId: 100001, index: "A", name: "Gym" } },
  ]);
  const map = mergeSolves(tick, lcA, lcB, cfC);

  it("one solver per member, every source listed, earliest time", () => {
    const e = map.get("leetcode:two-sum")!;
    expect(e.solvers.size).toBe(2);
    expect(e.solvers.get("a")).toEqual({ userId: "a", at: "2026-01-15T00:00:00.000Z", sources: ["codfollow", "leetcode"] });
    expect(e.title).toBe("Two Sum");
  });

  it("uses the first accepted Codeforces submission and skips gym", () => {
    expect(map.get("codeforces:4a")!.solvers.get("c")!.at).toBe("2026-02-11T00:00:00.000Z");
    expect([...map.keys()].some((k) => k.includes("100001"))).toBe(false);
  });

  it("recent rows: most-solved first, all-time solvers listed", () => {
    const { rows } = recentRows(map, "2026-02-05T00:00:00.000Z");
    expect(rows.map((r) => r.key)).toEqual(["leetcode:two-sum", "codeforces:4a"]);
    expect(rows[0].solvers.map((s) => s.userId)).toEqual(["a", "b"]);
    expect(recentRows(map, "2026-03-05T00:00:00.000Z").rows).toEqual([]);
  });

  it("recommendations are rows others solved and I didn't", () => {
    const { rows } = recentRows(map, "2000-01-01T00:00:00.000Z");
    expect(recommendations(rows, "a").map((r) => r.key)).toEqual(["codeforces:4a"]);
    expect(recommendations(rows, "c").map((r) => r.key)).toEqual(["leetcode:two-sum"]);
  });
});

/* ---------------- points / leaderboard ---------------- */

describe("points", () => {
  const events = [
    ev("a", "arena_solve", "arena:two-sum", "2026-12-01T10:00:00.000Z", { meta: { difficulty: "Hard" } }),
    ev("a", "arena_solve", "arena:two-sum", "2026-12-08T10:00:00.000Z", { meta: { difficulty: "Hard" } }), // repeat: no points
    ev("a", "arena_solve", "arena:lookup", "2026-12-08T11:00:00.000Z"), // difficulty from catalog lookup
    ev("b", "sheet_tick", "https://leetcode.com/problems/two-sum/", "2026-12-08T09:00:00.000Z"),
    ev("b", "sheet_tick", "https://leetcode.com/problems/3sum/", "2026-12-08T09:05:00.000Z"),
    ev("b", "sheet_untick", "https://leetcode.com/problems/3sum/", "2026-12-08T09:06:00.000Z"), // undone: no points
    ev("b", "daily_done", "https://leetcode.com/problems/two-sum/", "2026-12-09T09:00:00.000Z"),
    ev("b", "daily_done", "https://leetcode.com/problems/3sum/", "2026-12-09T20:00:00.000Z"), // second daily same day
    ev("c", "review", "https://leetcode.com/problems/two-sum/", "2026-12-08T09:00:00.000Z"), // no points
  ];
  const awards = awardsFromActivity(events, (slug) => (slug === "lookup" ? "Medium" : undefined));

  it("scores arena by difficulty, ticks 5 once, dailies 15 once a day", () => {
    expect(arenaPoints("hard")).toBe(40);
    expect(arenaPoints(undefined)).toBe(10);
    const by = (u: string) => awards.filter((a) => a.userId === u).reduce((n, a) => n + a.points, 0);
    expect(by("a")).toBe(40 + 20);
    expect(by("b")).toBe(5 + 15);
    expect(by("c")).toBe(0);
  });

  it("week starts Monday 00:00 UTC", () => {
    expect(weekStart(new Date("2026-12-09T15:00:00Z")).toISOString()).toBe("2026-12-07T00:00:00.000Z"); // Wednesday
    expect(weekStart(new Date("2026-12-06T23:59:00Z")).toISOString()).toBe("2026-11-30T00:00:00.000Z"); // Sunday
    expect(weekStart(new Date("2026-12-07T00:00:00Z")).toISOString()).toBe("2026-12-07T00:00:00.000Z"); // Monday
  });

  it("leaderboard: weekly window, everyone listed, ties broken by solves then order", () => {
    const week = leaderboard(awards, ["c", "b", "a"], "2026-12-07T00:00:00.000Z");
    expect(week).toEqual([
      { userId: "b", points: 20, solves: 2 },
      { userId: "a", points: 20, solves: 1 },
      { userId: "c", points: 0, solves: 0 },
    ]);
    expect(leaderboard(awards, ["a", "b", "c"])[0]).toEqual({ userId: "a", points: 60, solves: 2 });
  });

  it("streak counts consecutive active days ending today or yesterday", () => {
    const days = activeDays([ev("a", "review", "arena:x", "2026-12-06T01:00:00Z"), ev("a", "review", "arena:x", "2026-12-07T23:00:00Z"), ev("a", "sheet_untick", "arena:x", "2026-12-08T01:00:00Z")]).get("a")!;
    expect(currentStreak(days, "2026-12-08")).toBe(2); // untick doesn't count; yesterday keeps it alive
    expect(currentStreak(days, "2026-12-09")).toBe(0);
    expect(currentStreak(new Set(["2026-12-08", "2026-12-07"]), "2026-12-08")).toBe(2);
  });

  it("memberStats combines it all", () => {
    const { stats } = memberStats(events, ["a", "b", "c"], new Date("2026-12-09T22:00:00Z"));
    const b = stats.find((s) => s.userId === "b")!;
    expect(b).toMatchObject({ weekPoints: 20, allTimePoints: 20, weekSolves: 2, streak: 2, lastActiveAt: "2026-12-09T20:00:00.000Z" });
  });
});

describe("feed", () => {
  it("drops undone ticks, shows a problem once per member, adds platform solves", () => {
    const feed = buildFeed(
      [
        ev("a", "sheet_tick", "https://leetcode.com/problems/two-sum/", "2026-12-01T00:00:00.000Z", { title: "Two Sum" }),
        ev("a", "sheet_untick", "https://leetcode.com/problems/two-sum/", "2026-12-01T00:01:00.000Z"),
        ev("a", "sheet_tick", "https://leetcode.com/problems/3sum/", "2026-12-02T00:00:00.000Z", { title: "3Sum" }),
        ev("a", "sheet_tick", "https://leetcode.com/problems/3sum/", "2026-12-03T00:00:00.000Z", { title: "3Sum", meta: { sheetId: "other" } }),
      ],
      lcSolves("b", [{ title: "Two Sum", titleSlug: "two-sum", timestamp: String(Date.parse("2026-12-04T00:00:00Z") / 1000) }]),
    );
    expect(feed.map((f) => `${f.userId}:${f.title}:${f.source}`)).toEqual(["b:Two Sum:leetcode", "a:3Sum:codfollow"]);
  });
});

/* ---------------- invite codes and validation ---------------- */

describe("invite codes", () => {
  it("are 8 unambiguous characters", () => {
    for (let i = 0; i < 200; i++) {
      const c = generateInviteCode();
      expect(c).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
      expect(c).not.toMatch(/[01OIL]/);
    }
  });

  it("rejection-sample bytes outside the unbiased range", () => {
    let calls = 0;
    const rand = (n: number) => {
      calls++;
      // 255 is above 256 - 256 % 31 = 248 and must be skipped; 0 maps to the first symbol.
      return Uint8Array.from({ length: n }, (_, i) => (i % 2 ? 0 : 255));
    };
    expect(randomString(INVITE_ALPHABET, 8, rand)).toBe("AAAAAAAA");
    expect(calls).toBe(1);
  });

  it("normalise pasted codes and links", () => {
    expect(normaliseInviteCode("k7mp-2qxa")).toBe("K7MP2QXA");
    expect(normaliseInviteCode("https://codfollow.app/groups/join/K7MP2QXA?x=1")).toBe("K7MP2QXA");
    expect(normaliseInviteCode(" K7MP 2QXA ")).toBe("K7MP2QXA");
    expect(normaliseInviteCode("K7MP2QX0")).toBeNull(); // 0 is not in the alphabet
    expect(normaliseInviteCode("SHORT")).toBeNull();
    expect(normaliseInviteCode(42)).toBeNull();
  });
});

describe("validation", () => {
  it("cleans names and enforces lengths", () => {
    expect(cleanText("  Ada‮  Lovelace\u0007 ", "Name", { max: 40 })).toBe("Ada Lovelace");
    expect(() => cleanText("", "Name", { max: 40 })).toThrow(ApiError);
    expect(() => validateGroupInput({ name: "x" })).toThrow(/at least 2/);
    expect(() => validateGroupInput({ name: "x".repeat(LIMITS.groupName + 1) })).toThrow(/at most/);
    expect(validateGroupInput({ name: " DSA  buddies ", description: undefined })).toEqual({ name: "DSA buddies", description: "" });
    expect(() => validateGroupInput("nope")).toThrow(ApiError);
  });

  it("keeps only known platforms with sane handles", () => {
    expect(validateHandles({ codeforces: "tourist", leetcode: "https://leetcode.com/u/lee215/", email: "a@b.c", github: "bad handle!" })).toEqual({ codeforces: "tourist", leetcode: "lee215" });
    expect(() => validateHandles([])).toThrow(ApiError);
  });

  it("validates activity batches event by event", () => {
    const now = Date.parse("2026-12-08T12:00:00Z");
    const ok = { id: "a1", kind: "sheet_tick", ref: "https://leetcode.com/problems/two-sum/", title: "Two\nSum", at: "2026-12-08T10:00:00Z", meta: { sheetId: "s", nested: { x: 1 }, n: 3, "bad key": 1 } };
    const { events, skipped } = validateActivityBatch(
      {
        events: [
          ok,
          { ...ok }, // duplicate id
          { ...ok, id: "a2", kind: "arena_attempt" }, // not synced
          { ...ok, id: "a3", ref: "javascript:alert(1)" },
          { ...ok, id: "a4", at: "2027-06-01T00:00:00Z" }, // future
          { ...ok, id: "a5", at: "yesterday" },
          { ...ok, id: "a 6" },
          { ...ok, id: "a7", kind: "arena_solve", ref: "arena:two-sum", title: "x".repeat(500) },
          null,
        ],
      },
      now,
    );
    expect(skipped).toBe(7);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({ id: "a1", kind: "sheet_tick", ref: ok.ref, title: "Two Sum", at: "2026-12-08T10:00:00.000Z", meta: { sheetId: "s", n: 3 } });
    expect(events[1].title).toHaveLength(LIMITS.title);
    expect(() => validateActivityBatch({ nope: 1 })).toThrow(ApiError);
    expect(() => validateActivityBatch(Array.from({ length: LIMITS.batch + 1 }, () => ok))).toThrow(/At most/);
  });

  it("validates challenges", () => {
    const now = Date.parse("2026-12-08T12:00:00Z");
    expect(validateChallenge({ url: "https://codeforces.com/contest/4/problem/A", title: "Watermelon" }, now)).toEqual({ url: "https://codeforces.com/contest/4/problem/A", title: "Watermelon", endsAt: null });
    expect(validateChallenge({ url: "arena:two-sum", title: "Two Sum", endsAt: "2026-12-10" }, now).endsAt).toBe("2026-12-10T00:00:00.000Z");
    expect(() => validateChallenge({ url: "ftp://x", title: "t" }, now)).toThrow(/problem URL/);
    expect(() => validateChallenge({ url: "https://x.dev/p", title: "t", endsAt: "2026-01-01" }, now)).toThrow(/past/);
    expect(() => validateChallenge({ url: "https://x.dev/p", title: "" }, now)).toThrow(/required/);
  });
});

/* ---------------- database smoke test ---------------- */

describe("database (temp file)", () => {
  let dir: string;
  let db: Client;
  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "codfollow-groups-"));
    db = await openDb(`file:${path.join(dir, "test.db")}`);
    await openDb(`file:${path.join(dir, "test.db")}`); // schema setup is idempotent
  });
  afterAll(() => {
    db?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("runs the whole group lifecycle", async () => {
    const a = await repo.createUser(db, { name: "Ayesha", handles: {} });
    const b = await repo.createUser(db, { name: "Bilal", handles: {} });
    const c = await repo.createUser(db, { name: "Chen", handles: {} });

    // Only the hash of the device key is stored.
    const raw = await db.execute("SELECT token_hash FROM users");
    expect(raw.rows.map((r) => String(r.token_hash))).not.toContain(a.token);
    expect(String(raw.rows[0].token_hash)).toMatch(/^[0-9a-f]{64}$/);
    expect((await repo.userByToken(db, a.token))?.id).toBe(a.user.id);
    expect(await repo.userByToken(db, "x".repeat(43))).toBeNull();

    const g = await repo.createGroup(db, a.user.id, { name: "DSA buddies", description: "" });
    expect(g.inviteCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(await repo.joinByCode(db, b.user.id, g.inviteCode)).toEqual({ groupId: g.id, alreadyMember: false });
    expect(await repo.joinByCode(db, b.user.id, g.inviteCode)).toEqual({ groupId: g.id, alreadyMember: true });
    await expect(repo.joinByCode(db, b.user.id, "ZZZZZZZZ")).rejects.toThrow(/doesn't match/);
    expect((await repo.previewInvite(db, g.inviteCode))?.memberCount).toBe(2);

    // Members only.
    await expect(repo.requireMember(db, g.id, c.user.id)).rejects.toMatchObject({ status: 404 });
    await expect(repo.removeMember(db, g.id, b.user.id, a.user.id)).rejects.toMatchObject({ status: 403 });

    // Activity is idempotent on event id.
    const tick = { id: "e1", kind: "sheet_tick" as const, ref: "https://leetcode.com/problems/two-sum/", title: "Two Sum", at: new Date().toISOString(), meta: { sheetId: "interview-core" } };
    expect(await repo.insertActivity(db, a.user.id, [tick])).toBe(1);
    expect(await repo.insertActivity(db, a.user.id, [tick])).toBe(0);
    expect(await repo.insertActivity(db, b.user.id, [{ ...tick, ref: "https://leetcode.com/problems/two-sum/description/" }])).toBe(1); // same id, other user: separate
    await repo.insertActivity(db, b.user.id, [{ ...tick, id: "e2", ref: "https://leetcode.com/problems/contains-duplicate/", title: "Contains Duplicate" }]);

    const detail = await groupDetail(db, g.id, b.user.id);
    expect(detail.members.map((m) => m.name)).toEqual(["Ayesha", "Bilal"]);
    expect(detail.stats.find((s) => s.userId === b.user.id)).toMatchObject({ weekPoints: 10, weekSolves: 2, streak: 1 });
    expect(detail.feed).toHaveLength(3);

    const matrix = await sheetMatrix(db, g.id, a.user.id, "interview-core");
    const rows = matrix.sheet.sections.flatMap((s) => s.rows);
    expect(rows.find((r) => r.key === "leetcode:two-sum")!.solvers.map((s) => s.userId).sort()).toEqual([a.user.id, b.user.id].sort());
    expect(rows.find((r) => r.key === "leetcode:contains-duplicate")!.solvers.map((s) => s.userId)).toEqual([b.user.id]);
    expect(matrix.sources).toEqual([]);

    // Challenges: anyone pins, only setter/owner unpins.
    const ch = await repo.createChallenge(db, g.id, b.user.id, { url: "https://leetcode.com/problems/two-sum/description/", title: "Two Sum", endsAt: null });
    expect(ch.url).toBe("https://leetcode.com/problems/two-sum/");
    expect(await repo.listChallenges(db, g.id)).toHaveLength(1);
    await repo.deleteChallenge(db, g.id, a.user.id, ch.id);
    expect(await repo.listChallenges(db, g.id)).toHaveLength(0);

    // Owner tools.
    const code = await repo.regenerateInvite(db, g.id, a.user.id);
    expect(code).not.toBe(g.inviteCode);
    expect(await repo.previewInvite(db, g.inviteCode)).toBeNull();
    await repo.joinByCode(db, c.user.id, code);
    await repo.removeMember(db, g.id, a.user.id, c.user.id);
    expect((await repo.listMembers(db, g.id)).map((m) => m.id)).not.toContain(c.user.id);

    // Owner leaving hands over; the last one out deletes the group.
    expect(await repo.leaveGroup(db, g.id, a.user.id)).toEqual({ deleted: false, newOwnerId: b.user.id });
    expect((await repo.requireMember(db, g.id, b.user.id)).role).toBe("owner");
    expect(await repo.leaveGroup(db, g.id, b.user.id)).toEqual({ deleted: true });
    expect(await repo.previewInvite(db, code)).toBeNull();

    // Deleting an identity removes its activity.
    await repo.deleteUser(db, b.user.id);
    expect(await repo.getUser(db, b.user.id)).toBeNull();
    expect(await repo.memberActivity(db, [b.user.id])).toEqual([]);
  });

  it("enforces the groups-per-user limit", async () => {
    const u = await repo.createUser(db, { name: "Busy", handles: { codeforces: "tourist" } });
    for (let i = 0; i < LIMITS.groupsPerUser; i++) await repo.createGroup(db, u.user.id, { name: `G${i}`, description: "" });
    await expect(repo.createGroup(db, u.user.id, { name: "One more", description: "" })).rejects.toMatchObject({ status: 409 });
    expect((await repo.listGroupsForUser(db, u.user.id))[0]).toMatchObject({ role: "owner", memberCount: 1 });
  });
});
