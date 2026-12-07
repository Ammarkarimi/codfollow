import { describe, expect, it } from "vitest";
import { aggregate, computeStreaks } from "@/lib/aggregate";
import { parseAtcoderUpcoming } from "@/lib/contests";
import { addDays } from "@/lib/dates";
import { toIcs } from "@/lib/ics";
import { parseCodechefProfile } from "@/lib/platforms/codechef";
import { parseContributions } from "@/lib/platforms/github";
import { sanitizeHandle } from "@/lib/platforms/meta";
import { parseQuestionUrl } from "@/lib/questions";
import { nextTier, ratingStrength } from "@/lib/ratings";
import { parseProfileParams, profileQuery } from "@/lib/share";
import { initialSrs, review } from "@/lib/srs";
import { canonicalTopic } from "@/lib/topics";
import { parseSheetCsv } from "@/lib/tracker";
import type { PlatformStats } from "@/lib/types";

const stats = (p: Partial<PlatformStats> & Pick<PlatformStats, "platform">): PlatformStats => ({
  handle: "x",
  profileUrl: "",
  ok: true,
  solved: 0,
  contests: [],
  calendar: {},
  topics: {},
  badges: [],
  fetchedAt: "",
  ...p,
});

describe("streaks", () => {
  const today = "2026-12-07";
  it("counts a streak that ended yesterday as still current", () => {
    const cal = { [addDays(today, -1)]: 2, [addDays(today, -2)]: 1, [addDays(today, -5)]: 4 };
    const s = computeStreaks(cal, today);
    expect(s.current).toBe(2);
    expect(s.max).toBe(2);
    expect(s.activeDays).toBe(3);
    expect(s.totalSubmissions).toBe(7);
  });
  it("breaks the current streak after a missed day", () => {
    expect(computeStreaks({ [addDays(today, -2)]: 1 }, today).current).toBe(0);
  });
  it("finds the longest run across month boundaries", () => {
    const cal = { "2026-01-30": 1, "2026-01-31": 1, "2026-02-01": 1, "2026-02-03": 1 };
    expect(computeStreaks(cal, today).max).toBe(3);
  });
});

describe("aggregate", () => {
  it("merges calendars, difficulty and topics across platforms", () => {
    const a = aggregate(
      [
        stats({ platform: "leetcode", solved: 10, difficulty: { easy: 5, medium: 4, hard: 1 }, calendar: { "2026-12-06": 2 }, topics: { "Dynamic Programming": 3, Array: 4 } }),
        stats({ platform: "codeforces", solved: 5, calendar: { "2026-12-06": 1, "2026-12-07": 3 }, topics: { dp: 2, greedy: 1 }, rating: { current: 1500, max: 1600 } }),
        stats({ platform: "atcoder", ok: false, error: "down" }),
      ],
      "2026-12-07",
    );
    expect(a.totalSolved).toBe(15);
    expect(a.calendar["2026-12-06"]).toBe(3);
    expect(a.streaks.current).toBe(2);
    expect(a.difficulty).toEqual({ easy: 5, medium: 4, hard: 1 });
    expect(a.topics.find((t) => t.name === "Dynamic Programming")?.count).toBe(5);
    expect(a.score.total).toBeGreaterThan(0);
    expect(a.score.total).toBeLessThanOrEqual(1000);
    expect(a.insights.some((i) => i.kind === "tier" && i.title.includes("Specialist") === false)).toBe(true);
  });
  it("keeps GitHub activity out of the problem-solving heatmap", () => {
    const a = aggregate([stats({ platform: "github", calendar: { "2026-12-07": 9 }, extras: { contributionsLastYear: 9, stars: 0 } })], "2026-12-07");
    expect(a.calendar).toEqual({});
    expect(a.devCalendar["2026-12-07"]).toBe(9);
  });
});

describe("ratings", () => {
  it("normalises ratings monotonically", () => {
    expect(ratingStrength("codeforces", 1900)).toBeCloseTo(0.75);
    expect(ratingStrength("codeforces", 1000)).toBeLessThan(ratingStrength("codeforces", 1100));
    expect(ratingStrength("leetcode", 4000)).toBe(1);
  });
  it("finds the next title", () => {
    expect(nextTier("codeforces", 1350)).toEqual({ title: "Specialist", at: 1400, gap: 50 });
    expect(nextTier("codeforces", 3500)).toBeNull();
  });
});

describe("share links", () => {
  it("round-trips handles and drops unsafe input", () => {
    const cfg = parseProfileParams(new URLSearchParams("name=Ada&cf=ada&lc=https://leetcode.com/u/ada_l/&gh=<script>"));
    expect(cfg.handles).toEqual({ codeforces: "ada", leetcode: "ada_l" });
    expect(profileQuery(cfg)).toBe("name=Ada&cf=ada&lc=ada_l");
  });
  it("sanitises handles", () => {
    expect(sanitizeHandle("@tourist")).toBe("tourist");
    expect(sanitizeHandle("a b")).toBeNull();
    expect(sanitizeHandle("https://www.codechef.com/users/gennady.korotkevich")).toBe("gennady.korotkevich");
  });
});

describe("question URLs", () => {
  it("normalises platform URLs to stable keys", () => {
    expect(parseQuestionUrl("https://leetcode.com/problems/two-sum/description/")?.key).toBe("leetcode:two-sum");
    expect(parseQuestionUrl("https://codeforces.com/contest/1352/problem/c")?.key).toBe("codeforces:1352C");
    expect(parseQuestionUrl("https://codeforces.com/problemset/problem/1352/C")?.key).toBe("codeforces:1352C");
    expect(parseQuestionUrl("https://atcoder.jp/contests/abc300/tasks/abc300_a")?.key).toBe("atcoder:abc300_a");
    expect(parseQuestionUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("spaced repetition", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  it("grows intervals on success and resets on failure", () => {
    let s = initialSrs(now);
    expect(s.due).toBe("2026-12-08");
    s = review(s, 2, now);
    expect(s.interval).toBe(3);
    s = review(s, 2, now);
    expect(s.interval).toBe(7);
    s = review(s, 2, now);
    expect(s.interval).toBeGreaterThan(14);
    s = review(s, 0, now);
    expect(s.interval).toBe(1);
    expect(s.lapses).toBe(1);
    expect(s.ease).toBeGreaterThanOrEqual(1.3);
  });
});

describe("parsers", () => {
  it("parses CodeChef profile HTML", () => {
    const html = `<h1 class="h2-style">Gennady</h1><div class="rating-number">
      3355 </div><div class="rating-star"><span>&#9733;</span><span>&#9733;</span><span>&#9733;</span></div>
      <small>(Highest Rating 3445)</small><strong class='global-rank'>22</strong>
      <h3>Total Problems Solved: 632</h3>
      var all_rating = [{"code":"A","rating":"1500","rank":"10","name":"Starters 1","end_date":"2024-01-03 22:00:00"}];
      userDailySubmissionsStats = [{"date":"2024-1-3","value":4}];`;
    const s = parseCodechefProfile(html, "g");
    expect(s.solved).toBe(632);
    expect(s.rating).toMatchObject({ current: 3355, max: 3445, title: "3★", globalRank: 22 });
    expect(s.contests[0].date).toBe("2024-01-03T16:30:00.000Z");
    expect(s.calendar).toEqual({ "2024-01-03": 4 });
  });
  it("parses the GitHub contribution graph", () => {
    const html = `<td tabindex="0" data-ix="0" data-date="2026-12-06" id="contribution-day-component-0-0" data-level="1" class="ContributionCalendar-day"></td>
      <td data-date="2026-12-07" id="contribution-day-component-1-0" data-level="0"></td>
      <tool-tip id="t1" for="contribution-day-component-0-0" popover="manual">3 contributions on December 6th.</tool-tip>
      <tool-tip id="t2" for="contribution-day-component-1-0" popover="manual">No contributions on December 7th.</tool-tip>`;
    expect(parseContributions(html)).toEqual({ "2026-12-06": 3 });
  });
  it("parses AtCoder's upcoming contests table", () => {
    const html = `<div id="contest-table-upcoming"><table><tbody>
      <tr><td class="text-center"><a href='x'><time class='fixtime fixtime-full'>2026-12-12 21:00:00+0900</time></a></td>
      <td><a href="/contests/abc488">AtCoder Beginner Contest 488</a></td><td class="text-center">01:40</td><td> - 1999</td></tr>
      </tbody></table></div>`;
    const [c] = parseAtcoderUpcoming(html);
    expect(c).toMatchObject({ id: "ac-abc488", start: "2026-12-12T12:00:00.000Z", durationSec: 6000 });
  });
  it("imports CSV sheets with quoted cells", () => {
    const sheet = parseSheetCsv('section,title,url\nGraphs,"Islands, counted",https://leetcode.com/problems/number-of-islands/\nGraphs,bad,not-a-url', "Mine");
    expect(sheet.sections).toHaveLength(1);
    expect(sheet.sections[0].problems[0]).toMatchObject({ title: "Islands, counted", platform: "leetcode" });
  });
  it("maps topics across platforms", () => {
    expect(canonicalTopic("dfs and similar")).toBe(canonicalTopic("Depth-First Search"));
    expect(canonicalTopic("Union-Find")).toBe("Union Find");
  });
});

describe("ics", () => {
  it("produces a valid, folded calendar", () => {
    const ics = toIcs(
      [{ id: "cf-1", platform: "codeforces", name: "Codeforces Round, Div. 2; with a very long name that will need folding at seventy five octets", url: "https://codeforces.com/contests/1", start: "2026-12-12T14:35:00.000Z", durationSec: 7200 }],
      { reminderMinutes: 30, now: new Date("2026-12-07T00:00:00Z") },
    );
    expect(ics).toContain("DTSTART:20261212T143500Z");
    expect(ics).toContain("DTEND:20261212T163500Z");
    expect(ics).toContain("TRIGGER:-PT30M");
    expect(ics).toContain("Round\\, Div. 2\; with");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});
