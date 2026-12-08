import { describe, expect, it } from "vitest";
import type { ActivityEvent, ActivityKind } from "@/lib/activity";
import { cfBand, hash32, parseLeetcodeDaily, pickArenaOfTheDay, pickCodeforcesOfTheDay, secondsUntilUtcMidnight, type CfCandidate } from "@/lib/daily";
import { addDays } from "@/lib/dates";
import {
  ACHIEVEMENTS,
  computeEngagement,
  computeStreak,
  isoWeek,
  levelFromXp,
  localDayKey,
  normLanguage,
  normRef,
  reviewSummaryText,
  weeklyProgress,
  xpForLevel,
  yearInReview,
} from "@/lib/gamification";

let seq = 0;
const ev = (kind: ActivityKind, at: string, ref = "", meta?: ActivityEvent["meta"], title = ref): ActivityEvent => ({
  id: `e${++seq}`,
  kind,
  at,
  ref,
  title,
  meta,
});
const UTC = { tzOffset: 0 };
const LC = (slug: string) => `https://leetcode.com/problems/${slug}/`;
const NOW = new Date("2026-12-07T12:00:00Z"); // a Monday
const at = (day: string, time = "12:00:00") => `${day}T${time}Z`;
const unlocked = (events: ActivityEvent[], id: string, opts: Parameters<typeof computeEngagement>[1] = {}) =>
  computeEngagement(events, { now: NOW, ...UTC, ...opts }).achievements.find((a) => a.id === id)!.unlockedAt;

describe("XP rules", () => {
  it("scores arena solves by difficulty, once per problem", () => {
    const e = computeEngagement(
      [
        ev("arena_solve", at("2026-12-01"), "arena:two-sum", { difficulty: "Easy" }),
        ev("arena_solve", at("2026-12-01", "13:00:00"), "arena:two-sum", { difficulty: "Easy" }),
        ev("arena_solve", at("2026-12-02"), "arena:lru", { difficulty: "Medium" }),
        ev("arena_solve", at("2026-12-03"), "arena:median", { difficulty: "hard" }),
        ev("arena_attempt", at("2026-12-03"), "arena:median"),
      ],
      { now: NOW, ...UTC },
    );
    expect(e.xp.total).toBe(10 + 20 + 40);
    expect(e.xp.byKind.arena_solve).toBe(70);
    expect(e.solves).toHaveLength(3);
  });

  it("falls back to an injected difficulty lookup, then to Easy", () => {
    const e = computeEngagement([ev("arena_solve", at("2026-12-01"), "arena:x"), ev("arena_solve", at("2026-12-01"), "arena:y")], {
      now: NOW,
      ...UTC,
      difficultyOf: (r) => (r === "arena:x" ? "Hard" : undefined),
    });
    expect(e.xp.total).toBe(40 + 10);
  });

  it("dedupes sheet ticks per problem across sheets, reviews per problem per day, dailies per day, tracker adds per problem", () => {
    const e = computeEngagement(
      [
        ev("sheet_tick", at("2026-12-01"), LC("two-sum"), { sheetId: "core" }),
        ev("sheet_tick", at("2026-12-01"), "https://leetcode.com/problems/two-sum", { sheetId: "other" }),
        ev("review", at("2026-12-02", "08:00:00"), LC("two-sum"), { grade: 2 }),
        ev("review", at("2026-12-02", "09:00:00"), LC("two-sum"), { grade: 3 }),
        ev("review", at("2026-12-03"), LC("two-sum"), { grade: 3 }),
        ev("daily_done", at("2026-12-03", "01:00:00"), LC("daily-a")),
        ev("daily_done", at("2026-12-03", "02:00:00"), "arena:daily-b"),
        ev("daily_done", at("2026-12-04"), LC("daily-c")),
        ev("mock_done", at("2026-12-04"), "mock:1", { solved: 2, total: 2 }),
        ev("mock_done", at("2026-12-05"), "mock:2", { solved: 1, total: 2 }),
        ev("tracker_add", at("2026-12-05"), LC("x")),
        ev("tracker_add", at("2026-12-06"), LC("x")),
        ev("sheet_untick", at("2026-12-06"), LC("never-ticked"), { sheetId: "core" }),
      ],
      { now: NOW, ...UTC },
    );
    expect(e.xp.byKind.sheet_tick).toBe(5);
    expect(e.xp.byKind.review).toBe(6);
    expect(e.reviews).toBe(2);
    expect(e.xp.byKind.daily_done).toBe(30);
    expect(e.xp.byKind.mock_done).toBe(60);
    expect(e.xp.byKind.tracker_add).toBe(1);
    expect(e.xp.total).toBe(5 + 6 + 30 + 60 + 1);
    // two-sum, daily-a, daily-b, daily-c
    expect(e.solves.map((s) => s.ref).sort()).toEqual(["arena:daily-b", normRef(LC("daily-a")), normRef(LC("daily-c")), normRef(LC("two-sum"))].sort());
  });

  it("cancels a tick's XP when it is unticked, and re-awards it once on a re-tick", () => {
    const tick = (d: string, sheetId = "core") => ev("sheet_tick", at(d), LC("a"), { sheetId });
    const untick = (d: string, sheetId = "core") => ev("sheet_untick", at(d), LC("a"), { sheetId });
    expect(computeEngagement([tick("2026-12-01"), untick("2026-12-02")], { now: NOW, ...UTC }).xp.total).toBe(0);
    const again = computeEngagement([tick("2026-12-01"), untick("2026-12-02"), tick("2026-12-03")], { now: NOW, ...UTC });
    expect(again.xp.total).toBe(5);
    expect(again.xp.ledger[0].day).toBe("2026-12-03");
    expect(again.solves).toHaveLength(1);
    expect(again.solves[0].day).toBe("2026-12-03");
    // Held by two sheets: unticking one keeps it, unticking both removes it.
    const two = [tick("2026-12-01", "s1"), tick("2026-12-01", "s2"), untick("2026-12-02", "s2")];
    expect(computeEngagement(two, { now: NOW, ...UTC }).xp.total).toBe(5);
    const none = computeEngagement([...two, untick("2026-12-03", "s1")], { now: NOW, ...UTC });
    expect(none.xp.total).toBe(0);
    expect(none.solves).toHaveLength(0);
  });

  it("ignores malformed events", () => {
    const bad = { id: "x", kind: "sheet_tick", at: "not a date", ref: "r", title: "t" } as ActivityEvent;
    expect(computeEngagement([bad], { now: NOW, ...UTC }).xp.total).toBe(0);
  });
});

describe("levels", () => {
  it("follows a gentle curve: 50 XP more per level", () => {
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 50, 150, 300, 500]);
    expect(levelFromXp(0)).toMatchObject({ level: 1, title: "First steps", needed: 50, progress: 0 });
    expect(levelFromXp(49).level).toBe(1);
    expect(levelFromXp(50).level).toBe(2);
    const l = levelFromXp(200);
    expect(l).toMatchObject({ level: 3, title: "Apprentice", floor: 150, next: 300, into: 50, needed: 100 });
    expect(l.progress).toBeCloseTo(1 / 3);
    expect(l.nextTitle).toEqual({ level: 5, title: "Problem solver" });
  });
});

describe("practice streak with rest days", () => {
  const today = "2026-12-07";
  const run = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

  it("keeps a streak alive while today is still open", () => {
    const s = computeStreak(run("2026-12-04", 3), today); // 4, 5, 6
    expect(s).toMatchObject({ current: 3, longest: 3, todayDone: false, restDays: [] });
  });

  it("covers a single missed day with a rest day", () => {
    const days = [...run("2026-11-30", 3), ...run("2026-12-04", 4)]; // miss Dec 3
    const s = computeStreak(days, today);
    expect(s.current).toBe(7);
    expect(s.restDays).toEqual(["2026-12-03"]);
    expect(s.restAvailable).toBe(false);
    expect(s.restAvailableOn).toBe("2026-12-10");
  });

  it("covers yesterday as a rest day when today hasn't been practised yet", () => {
    const s = computeStreak(run("2026-12-01", 5), today); // last active Dec 5, missed Dec 6
    expect(s.current).toBe(5);
    expect(s.restDays).toEqual(["2026-12-06"]);
  });

  it("breaks after two missed days in a row", () => {
    const s = computeStreak([...run("2026-11-25", 5), ...run("2026-12-02", 2)], today); // miss Nov 30, Dec 1
    expect(s.longest).toBe(5);
    expect(s.current).toBe(0); // Dec 4-6 missed as well
  });

  it("allows only one rest day per 7 days", () => {
    // Active Nov 28, 29, miss 30 (rest), active Dec 1, 2, miss 3 (second miss within 7 days: breaks), active 4..7
    const days = ["2026-11-28", "2026-11-29", "2026-12-01", "2026-12-02", ...run("2026-12-04", 4)];
    const s = computeStreak(days, today);
    expect(s.current).toBe(4);
    expect(s.longest).toBe(4);
    expect(s.todayDone).toBe(true);
    // A miss exactly 7 days after the last rest day is covered again; 6 days after is not.
    const ok = computeStreak(["2026-11-24", ...run("2026-11-26", 6), "2026-12-03"], "2026-12-03"); // miss Nov 25 and Dec 2
    expect(ok.restDays).toEqual(["2026-11-25", "2026-12-02"]);
    expect(ok.current).toBe(8);
    const tooSoon = computeStreak(["2026-11-24", ...run("2026-11-26", 5), ...run("2026-12-02", 2)], "2026-12-03"); // miss Nov 25 and Dec 1
    expect(tooSoon.current).toBe(2);
    expect(tooSoon.longest).toBe(6);
  });

  it("uses local days: the same events give different streaks in different time zones", () => {
    const events = [
      ev("sheet_tick", "2026-12-04T19:00:00Z", LC("a"), { sheetId: "core" }), // UTC Dec 4, India Dec 5 00:30
      ev("sheet_tick", "2026-12-05T10:00:00Z", LC("b"), { sheetId: "core" }), // Dec 5 in both
      ev("sheet_tick", "2026-12-06T10:00:00Z", LC("c"), { sheetId: "core" }), // Dec 6
      ev("review", "2026-12-07T03:00:00Z", LC("a")), // UTC Dec 7, California Dec 6 19:00 (winter, UTC-8)
    ];
    const now = new Date("2026-12-07T04:00:00Z");
    const utc = computeEngagement(events, { now, tzOffset: 0 });
    expect(utc.today).toBe("2026-12-07");
    expect(utc.streak).toMatchObject({ current: 4, todayDone: true });
    const india = computeEngagement(events, { now, tzOffset: 330 });
    expect(india.streak).toMatchObject({ current: 3, todayDone: true }); // Dec 5, 6, 7
    const california = computeEngagement(events, { now, tzOffset: -480 });
    expect(california.today).toBe("2026-12-06");
    expect(california.streak).toMatchObject({ current: 3, todayDone: true }); // Dec 4, 5, 6
    expect(localDayKey("2026-12-04T19:00:00Z", 330)).toBe("2026-12-05");
    // Night owl only where it really was after midnight.
    expect(india.achievements.find((a) => a.id === "night-owl")!.unlockedAt).toBe("2026-12-04T19:00:00Z");
    expect(utc.achievements.find((a) => a.id === "night-owl")!.unlockedAt).toBeNull();
  });

  it("does not count tracker adds or unticks as practice", () => {
    const e = computeEngagement([ev("tracker_add", at("2026-12-07"), LC("x"))], { now: NOW, ...UTC });
    expect(e.streak.current).toBe(0);
  });
});

describe("achievements", () => {
  it("has about twenty, each with copy", () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) expect(a.name && a.description && a.howTo).toBeTruthy();
  });

  it("unlocks first solve and volume milestones at the moment the count is reached", () => {
    const events = Array.from({ length: 12 }, (_, i) => ev("sheet_tick", at("2026-12-01", `1${i % 10}:0${Math.floor(i / 10)}:00`), LC(`p${i}`), { sheetId: "core" }));
    expect(unlocked(events, "first-solve")).toBe(events[0].at);
    const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
    expect(unlocked(events, "solved-10")).toBe(sorted[9].at);
    expect(unlocked(events, "solved-50")).toBeNull();
    const e = computeEngagement(events, { now: NOW, ...UTC });
    expect(e.achievements.find((a) => a.id === "solved-50")!.progress).toEqual({ value: 12, target: 50 });
  });

  it("does not count tick/untick of the same problem toward milestones", () => {
    const events = Array.from({ length: 20 }, (_, i) => ev(i % 2 ? "sheet_untick" : "sheet_tick", at("2026-12-01", `10:${String(i).padStart(2, "0")}:00`), LC("same"), { sheetId: "core" }));
    expect(unlocked(events, "solved-10")).toBeNull();
    expect(unlocked(events, "first-solve")).not.toBeNull(); // never revoked
  });

  it("unlocks skill achievements", () => {
    const events = [
      ev("arena_solve", at("2026-12-01"), "arena:a", { difficulty: "Medium", language: "python3" }),
      ev("arena_solve", at("2026-12-02"), "arena:b", { difficulty: "Hard", language: "javascript" }),
      ev("mock_done", at("2026-12-03"), "mock:1"),
    ];
    expect(unlocked(events, "arena-python")).toBe(events[0].at);
    expect(unlocked(events, "arena-javascript")).toBe(events[1].at);
    expect(unlocked(events, "first-hard")).toBe(events[1].at);
    expect(unlocked(events, "first-mock")).toBe(events[2].at);
    expect(normLanguage("Python")).toBe("python");
    expect(normLanguage("js")).toBe("javascript");
    expect(normLanguage("cpp")).toBe("other");
  });

  it("counts reviews once per problem per day", () => {
    const events = Array.from({ length: 12 }, (_, i) => ev("review", at(addDays("2026-11-01", i)), LC("r"), { grade: 2 }));
    expect(unlocked(events, "reviews-10")).toBe(events[9].at);
    const spam = Array.from({ length: 12 }, (_, i) => ev("review", at("2026-12-01", `10:${String(i).padStart(2, "0")}:00`), LC("r")));
    expect(unlocked(spam, "reviews-10")).toBeNull();
  });

  it("unlocks a completed sheet section only with the section map", () => {
    const sections = { core: [{ name: "Arrays", refs: [LC("a"), LC("b")] }, { name: "Graphs", refs: [LC("c")] }] };
    const events = [
      ev("sheet_tick", at("2026-12-01"), LC("a"), { sheetId: "core" }),
      ev("sheet_tick", at("2026-12-02"), "https://leetcode.com/problems/b", { sheetId: "core" }),
    ];
    const e = computeEngagement(events, { now: NOW, ...UTC, sections });
    const a = e.achievements.find((x) => x.id === "section-complete")!;
    expect(a.unlockedAt).toBe(events[1].at);
    expect(a.detail).toBe("Arrays");
    expect(unlocked(events, "section-complete")).toBeNull();
    // Ticked in a different sheet: doesn't complete this one.
    expect(unlocked(events.map((x) => ({ ...x, meta: { sheetId: "other" } })), "section-complete", { sections })).toBeNull();
  });

  it("unlocks streak, habit and comeback achievements", () => {
    const days = Array.from({ length: 8 }, (_, i) => addDays("2026-11-28", i)); // Sat Nov 28 .. Sat Dec 5
    const events = days.map((d) => ev("daily_done", at(d, "06:30:00"), LC(`d-${d}`)));
    expect(unlocked(events, "early-bird")).toBe(events[0].at);
    expect(unlocked(events, "streak-3")).toBe(events[2].at);
    expect(unlocked(events, "streak-7")).toBe(events[6].at);
    expect(unlocked(events, "weekend-warrior")).toBe(events[1].at); // Sun Nov 29
    expect(unlocked(events, "daily-5")).toBe(events[4].at);
    expect(unlocked(events, "comeback")).toBeNull();
    const back = [ev("review", at("2026-11-01"), LC("x")), ev("review", at("2026-11-16"), LC("x"))];
    expect(unlocked(back, "comeback")).toBe(back[1].at);
    expect(unlocked([ev("review", at("2026-11-01"), LC("x")), ev("review", at("2026-11-15"), LC("x"))], "comeback")).toBeNull();
  });

  it("reaches streak achievements through a rest day", () => {
    const days = ["2026-11-26", "2026-11-27", "2026-11-29"]; // Nov 28 is a rest day
    const events = days.map((d) => ev("review", at(d), LC(d)));
    expect(unlocked(events, "streak-3")).toBe(events[2].at);
  });
});

describe("weekly goal", () => {
  it("computes ISO weeks, including year boundaries", () => {
    expect(isoWeek("2026-12-07")).toMatchObject({ label: "2026-W50", start: "2026-12-07", end: "2026-12-13" });
    expect(isoWeek("2026-12-13").label).toBe("2026-W50");
    expect(isoWeek("2026-01-01")).toMatchObject({ label: "2026-W01", start: "2025-12-29" });
    expect(isoWeek("2021-01-03")).toMatchObject({ year: 2020, week: 53 });
    expect(isoWeek("2024-12-30").label).toBe("2025-W01");
    expect(isoWeek("2027-01-01").label).toBe("2026-W53");
  });

  it("counts distinct problems solved in the current ISO week only", () => {
    const events = [
      ev("sheet_tick", at("2026-12-06"), LC("last-week"), { sheetId: "core" }), // Sunday of W49
      ev("sheet_tick", at("2026-12-07"), LC("a"), { sheetId: "core" }),
      ev("arena_solve", at("2026-12-08"), "arena:b", { difficulty: "Easy" }),
      ev("daily_done", at("2026-12-09"), LC("a")), // already solved this week
      ev("sheet_tick", at("2026-12-09"), LC("c"), { sheetId: "core" }),
      ev("sheet_untick", at("2026-12-09", "13:00:00"), LC("c"), { sheetId: "core" }),
    ];
    const e = computeEngagement(events, { now: new Date("2026-12-09T15:00:00Z"), ...UTC });
    const w = weeklyProgress(e.solves, 5, e.today);
    expect(w.solved).toBe(2);
    expect(w.target).toBe(5);
    expect(w.progress).toBeCloseTo(0.4);
    expect(w.daysLeft).toBe(4);
    expect(w.perDay.map((d) => d.solves)).toEqual([1, 1, 0, 0, 0, 0, 0]);
    expect(weeklyProgress(e.solves, 0, e.today).target).toBe(1);
  });
});

describe("daily picks", () => {
  const arena = Array.from({ length: 40 }, (_, i) => ({ slug: `p${i}`, title: `P${i}`, difficulty: (["Easy", "Medium", "Hard"] as const)[i % 3], tags: [] }));
  const cf: CfCandidate[] = Array.from({ length: 300 }, (_, i) => ({
    contestId: 1000 + i,
    index: "A",
    name: `CF ${i}`,
    rating: 800 + (i % 28) * 100,
    tags: i % 50 === 0 ? ["*special"] : ["math"],
    solvedCount: i % 7 === 0 ? 10 : 5000,
  }));

  it("returns the same arena problem for the same date, regardless of order", () => {
    const a = pickArenaOfTheDay(arena, "2026-12-07");
    expect(a).toEqual(pickArenaOfTheDay([...arena].reverse(), "2026-12-07"));
    expect(a!.url).toBe(`/arena/${a!.slug}`);
    const month = new Set(Array.from({ length: 30 }, (_, i) => pickArenaOfTheDay(arena, addDays("2026-12-01", i))!.slug));
    expect(month.size).toBeGreaterThan(10);
    expect(pickArenaOfTheDay([], "2026-12-07")).toBeNull();
  });

  it("mostly keeps the day's pick when the catalog grows", () => {
    let changed = 0;
    for (let i = 0; i < 60; i++) {
      const d = addDays("2026-01-01", i);
      if (pickArenaOfTheDay(arena, d)!.slug !== pickArenaOfTheDay([...arena, { slug: "new", title: "N", difficulty: "Easy" as const, tags: [] }], d)!.slug) changed++;
    }
    expect(changed).toBeLessThan(10);
  });

  it("picks a well-tested Codeforces problem near the rating, deterministically", () => {
    const p = pickCodeforcesOfTheDay(cf, 1430, "2026-12-07")!;
    expect(p).toEqual(pickCodeforcesOfTheDay([...cf].reverse(), 1430, "2026-12-07"));
    expect(Math.abs(p.rating - 1400)).toBeLessThanOrEqual(100);
    expect(p.solvedCount).toBeGreaterThanOrEqual(500);
    expect(p.url).toMatch(/^https:\/\/codeforces\.com\/problemset\/problem\/\d+\/A$/);
    expect(pickCodeforcesOfTheDay([], 1400, "2026-12-07")).toBeNull();
    expect(cfBand(undefined)).toBe(1200);
    expect(cfBand(4000)).toBe(3500);
    expect(cfBand(1249)).toBe(1200);
  });

  it("hashes stably and knows when the day ends", () => {
    expect(hash32("2026-12-07")).toBe(hash32("2026-12-07"));
    expect(hash32("a")).not.toBe(hash32("b"));
    expect(secondsUntilUtcMidnight(new Date("2026-12-07T23:59:00Z"))).toBe(60);
  });

  it("parses LeetCode's daily challenge", () => {
    const d = parseLeetcodeDaily({
      data: { activeDailyCodingChallengeQuestion: { date: "2026-12-07", link: "/problems/x/", question: { title: "X", titleSlug: "x", difficulty: "Medium", topicTags: [{ name: "Greedy" }] } } },
    });
    expect(d).toEqual({ date: "2026-12-07", title: "X", slug: "x", url: "https://leetcode.com/problems/x/", difficulty: "Medium", tags: ["Greedy"] });
    expect(parseLeetcodeDaily({ data: { activeDailyCodingChallengeQuestion: null } })).toBeNull();
    expect(parseLeetcodeDaily(null)).toBeNull();
  });
});

describe("year in review", () => {
  it("summarises a year from activity", () => {
    const events = [
      ev("sheet_tick", at("2025-12-31"), LC("old"), { sheetId: "core" }),
      ev("sheet_tick", at("2026-03-02"), LC("a"), { sheetId: "core" }),
      ev("sheet_tick", at("2026-03-03"), LC("b"), { sheetId: "core", difficulty: "Hard" }),
      ev("arena_solve", at("2026-03-04"), "arena:c", { difficulty: "Medium", tags: "Graphs, BFS" }),
      ev("review", at("2026-05-01"), LC("a")),
      ev("daily_done", at("2026-06-01"), LC("d")),
    ];
    const e = computeEngagement(events, { now: NOW, ...UTC });
    const r = yearInReview(e, 2026, { tagsOf: (ref) => (ref === normRef(LC("a")) ? ["Arrays"] : []) });
    expect(r.problems).toBe(4);
    expect(r.xp).toBe(5 + 5 + 20 + 3 + 15);
    expect(r.activeDays).toBe(5);
    expect(r.longestStreak).toBe(3);
    expect(r.busiestMonth).toEqual({ month: 2, problems: 3, xp: 30 });
    expect(r.months[5]).toMatchObject({ problems: 1, xp: 15, activeDays: 1 });
    expect(r.difficulty).toEqual({ Easy: 0, Medium: 1, Hard: 1, Unknown: 2 });
    expect(r.topSheets).toEqual([{ id: "core", count: 2 }]);
    expect(r.topTags.map((t) => t.name).sort()).toEqual(["Arrays", "BFS", "Graphs"]);
    expect(r.achievements.map((a) => a.id)).toContain("first-hard");
    expect(r.achievements.map((a) => a.id)).not.toContain("first-solve"); // unlocked in 2025
    const text = reviewSummaryText(r, { sheetTitle: () => "Interview Core" });
    expect(text).toContain("Problems solved: 4");
    expect(text).toContain("Busiest month: March (3 problems)");
    expect(text).toContain("Top sheets: Interview Core");
  });
});
