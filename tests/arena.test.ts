import { describe, expect, it } from "vitest";
import { ALL_PROBLEMS } from "../scripts/arena/problems/index";
import problemsJson from "@/data/arena/problems.json";
import summaryJson from "@/data/arena/summary.json";
import { ARENA_PROBLEMS, ARENA_TAGS, arenaProblemOfTheDay, arenaScratchHref, EXTRA_ARENA_TAGS } from "@/lib/arena/catalog";
import { normalizeOutput, outputsMatch, overallVerdict, verdictFor } from "@/lib/arena/judge";
import type { ArenaProblem } from "@/lib/arena/types";
import { CORE_TOPICS, canonicalTopic } from "@/lib/topics";

const problems = problemsJson as ArenaProblem[];
const defs = new Map(ALL_PROBLEMS.map((d) => [d.slug, d]));
const RESERVED = new Set(["mock", "scratch", "data"]);
const ALLOWED_TAGS = new Set([...CORE_TOPICS.map((t) => t.topic), ...EXTRA_ARENA_TAGS]);

describe("arena problem set schema", () => {
  it("has at least 40 problems across all three difficulties", () => {
    expect(problems.length).toBeGreaterThanOrEqual(40);
    for (const d of ["Easy", "Medium", "Hard"]) expect(problems.filter((p) => p.difficulty === d).length).toBeGreaterThanOrEqual(8);
  });

  it("uses unique, URL-safe, non-reserved slugs", () => {
    const slugs = problems.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) {
      expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(RESERVED.has(s)).toBe(false);
    }
  });

  it("has complete statements, 2–3 samples with explanations and hidden tests", () => {
    for (const p of problems) {
      expect(p.title.length, p.slug).toBeGreaterThan(2);
      expect(p.statement.length, p.slug).toBeGreaterThan(80);
      expect(p.input.length, p.slug).toBeGreaterThan(10);
      expect(p.output.length, p.slug).toBeGreaterThan(5);
      expect(p.constraints.length, p.slug).toBeGreaterThan(0);
      expect(p.samples.length, p.slug).toBeGreaterThanOrEqual(2);
      expect(p.samples.length, p.slug).toBeLessThanOrEqual(3);
      for (const s of p.samples) {
        expect(s.explanation.length, p.slug).toBeGreaterThan(10);
        expect(s.output.length, p.slug).toBeGreaterThan(0);
      }
      expect(p.tests.length, p.slug).toBeGreaterThanOrEqual(8);
      expect(p.timeLimitMs).toBeGreaterThanOrEqual(1000);
    }
  });

  it("only uses canonical tag names (core topics plus a few canonical extras)", () => {
    for (const p of problems)
      for (const t of p.tags) {
        expect(ALLOWED_TAGS.has(t), `${p.slug}: ${t}`).toBe(true);
        expect(canonicalTopic(t)).toBe(t);
      }
  });

  it("covers every interview-core topic", () => {
    const used = new Set(problems.flatMap((p) => p.tags));
    for (const { topic } of CORE_TOPICS) expect(used.has(topic), topic).toBe(true);
    expect(ARENA_TAGS.length).toBe(used.size);
  });

  it("keeps the data small enough for the browser", () => {
    expect(JSON.stringify(problems).length).toBeLessThan(2_000_000);
    for (const p of problems) for (const t of p.tests) expect(t.input.length, p.slug).toBeLessThan(40_000);
  });

  it("catalog summaries match the full data", () => {
    expect(summaryJson.length).toBe(problems.length);
    expect(ARENA_PROBLEMS.map((p) => p.slug)).toEqual(problems.map((p) => p.slug));
    for (const s of ARENA_PROBLEMS) expect(Object.keys(s).sort()).toEqual(["difficulty", "slug", "tags", "title"]);
  });
});

describe("reference solutions", () => {
  for (const p of problems) {
    it(`${p.slug}: reproduces every expected output`, () => {
      const def = defs.get(p.slug);
      expect(def, "definition exists").toBeDefined();
      for (const [i, t] of [...p.samples, ...p.tests].entries()) {
        expect(outputsMatch(def!.solve(t.input), t.output), `${p.slug} test ${i + 1}`).toBe(true);
      }
    });
  }

  for (const def of ALL_PROBLEMS.filter((d) => d.brute)) {
    it(`${def.slug}: agrees with a brute-force solution on small tests`, () => {
      const p = problems.find((x) => x.slug === def.slug)!;
      let checked = 0;
      for (const t of [...p.samples, ...p.tests]) {
        if (t.input.length > 3000) continue;
        const b = def.brute!(t.input);
        if (b.includes("skip")) continue;
        expect(normalizeOutput(b), `${def.slug} input:\n${t.input.slice(0, 200)}`).toBe(normalizeOutput(t.output));
        checked++;
      }
      expect(checked).toBeGreaterThan(2);
    });
  }
});

describe("output comparison", () => {
  it("ignores trailing spaces per line and trailing blank lines", () => {
    expect(outputsMatch("1 2 3  \n4\t\n\n\n", "1 2 3\n4")).toBe(true);
    expect(outputsMatch("YES\r\nNO\r\n", "YES\nNO")).toBe(true);
    expect(normalizeOutput("a \n\nb \n\n")).toBe("a\n\nb");
  });

  it("still compares leading whitespace, inner blank lines and content", () => {
    expect(outputsMatch(" 1", "1")).toBe(false);
    expect(outputsMatch("1\n\n2", "1\n2")).toBe(false);
    expect(outputsMatch("1 2", "1  2")).toBe(false);
    expect(outputsMatch("", "0")).toBe(false);
    expect(outputsMatch("", "\n\n")).toBe(true);
  });

  it("maps runner outcomes to verdicts", () => {
    const ok = { stdout: "5\n", stderr: "", timeMs: 3 };
    expect(verdictFor({ ...ok, status: "ok" }, "5")).toBe("Accepted");
    expect(verdictFor({ ...ok, status: "ok" }, "6")).toBe("Wrong answer");
    expect(verdictFor({ ...ok, status: "tle" }, "5")).toBe("Time limit exceeded");
    expect(verdictFor({ ...ok, status: "re" }, "5")).toBe("Runtime error");
    expect(verdictFor({ ...ok, status: "ce" }, "5")).toBe("Compilation error");
    expect(overallVerdict(["Accepted", "Accepted"])).toBe("Accepted");
    expect(overallVerdict(["Accepted", "Wrong answer", "Runtime error"])).toBe("Wrong answer");
    expect(overallVerdict([])).toBe("Accepted");
  });
});

describe("problem of the day", () => {
  it("is deterministic per UTC date and ignores the time of day", () => {
    const a = arenaProblemOfTheDay(new Date("2026-03-14T00:00:01Z"));
    const b = arenaProblemOfTheDay(new Date("2026-03-14T23:59:59Z"));
    const c = arenaProblemOfTheDay("2026-03-14");
    expect(a).not.toBeNull();
    expect(a!.slug).toBe(b!.slug);
    expect(a!.slug).toBe(c!.slug);
  });

  it("changes day to day and cycles through every problem before repeating", () => {
    const start = Date.UTC(2026, 0, 1);
    const n = ARENA_PROBLEMS.length;
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) seen.add(arenaProblemOfTheDay(new Date(start + i * 86_400_000 + 12 * 3_600_000))!.slug);
    expect(seen.size).toBe(n);
  });

  it("returns null for an invalid date string", () => {
    expect(arenaProblemOfTheDay("not a date")).toBeNull();
  });
});

describe("scratchpad links", () => {
  it("encodes the external URL and title", () => {
    expect(arenaScratchHref("https://example.com/p?id=1&x=2", "Two Sum")).toBe("/arena/scratch?u=https%3A%2F%2Fexample.com%2Fp%3Fid%3D1%26x%3D2&t=Two%20Sum");
    expect(arenaScratchHref("https://example.com/a")).toBe("/arena/scratch?u=https%3A%2F%2Fexample.com%2Fa");
  });
});
