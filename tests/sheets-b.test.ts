import { describe, expect, it } from "vitest";
import { ALL_SHEETS } from "@/data/sheets";
import { SHEETS_B } from "@/data/sheets/registry-b";
import { parseQuestionUrl } from "@/lib/questions";

const total = (id: string) => {
  const s = SHEETS_B.find((x) => x.id === id);
  return s ? s.sections.reduce((n, x) => n + x.problems.length, 0) : -1;
};

const URL_SHAPE: Record<string, RegExp> = {
  leetcode: /^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/,
  codeforces: /^https:\/\/codeforces\.com\/problemset\/problem\/\d+\/[A-Z]\d?$/,
};

describe("workstream B sheets", () => {
  it("has unique ids, also across every built-in sheet", () => {
    const ids = SHEETS_B.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const all = ALL_SHEETS.map((s) => s.id);
    expect(all.length - new Set(all).size).toBe(0);
  });

  it("carries attribution and a known category", () => {
    for (const s of SHEETS_B) {
      expect(s.title, s.id).toBeTruthy();
      expect(s.description.length, s.id).toBeGreaterThan(20);
      expect(s.author, s.id).toBeTruthy();
      expect(() => new URL(s.sourceUrl ?? ""), s.id).not.toThrow();
      expect(s.sourceUrl, s.id).toMatch(/^https:\/\//);
      expect(["Interview prep", "Competitive programming"], s.id).toContain(s.category);
    }
  });

  it("has non-empty, named sections", () => {
    for (const s of SHEETS_B) {
      expect(s.sections.length, s.id).toBeGreaterThan(0);
      for (const sec of s.sections) {
        expect(sec.name.trim(), s.id).not.toBe("");
        expect(sec.problems.length, `${s.id} / ${sec.name}`).toBeGreaterThan(0);
      }
    }
  });

  it("stores valid, canonical problem URLs and only metadata fields", () => {
    for (const s of SHEETS_B) {
      for (const sec of s.sections) {
        for (const p of sec.problems) {
          const where = `${s.id} / ${sec.name} / ${p.title}`;
          expect(p.title.trim(), where).not.toBe("");
          expect(URL_SHAPE[p.platform], where).toBeDefined();
          expect(p.url, where).toMatch(URL_SHAPE[p.platform]);
          // Round-trips through the tracker's URL parser unchanged, so progress keys line up.
          const parsed = parseQuestionUrl(p.url);
          expect(parsed?.platform, where).toBe(p.platform);
          expect(parsed?.url, where).toBe(p.url);
          if (p.platform === "leetcode") expect(["Easy", "Medium", "Hard"], where).toContain(p.difficulty);
          else if (p.difficulty !== undefined) expect(p.difficulty, where).toMatch(/^\d{3,4}$/);
          for (const k of Object.keys(p)) expect(["title", "url", "difficulty", "platform", "tags"], where).toContain(k);
        }
      }
    }
  });

  it("never lists the same problem twice in one sheet", () => {
    for (const s of SHEETS_B) {
      const urls = s.sections.flatMap((x) => x.problems.map((p) => p.url));
      const dups = urls.filter((u, i) => urls.indexOf(u) !== i);
      expect(dups, s.id).toEqual([]);
    }
  });

  it("matches the published sizes of each list", () => {
    expect(total("blind-75")).toBe(75);
    expect(total("neetcode-150")).toBe(150);
    expect(total("neetcode-250")).toBe(250);
    expect(total("grind-75")).toBe(75);
    expect(total("grind-169")).toBe(169);
    expect(total("leetcode-75")).toBe(75);
    expect(total("top-interview-150")).toBe(150);
    expect(total("top-100-liked")).toBe(100);
    expect(total("sql-50")).toBe(50);
    expect(total("cp-31")).toBe(372);
    const ladders = SHEETS_B.filter((s) => s.id.startsWith("a2oj-ladder-"));
    expect(ladders.length).toBe(11);
    for (const l of ladders) expect(total(l.id), l.id).toBeGreaterThanOrEqual(95);
    for (const l of ladders) expect(total(l.id), l.id).toBeLessThanOrEqual(100);
    expect(total("a2oj-division-ladders")).toBeGreaterThan(680);
    expect(total("a2oj-division-ladders")).toBeLessThanOrEqual(700);
  });

  it("keeps each source's own structure", () => {
    const byId = (id: string) => SHEETS_B.find((s) => s.id === id)!;
    expect(byId("neetcode-150").sections.map((s) => s.name).slice(0, 3)).toEqual(["Arrays & Hashing", "Two Pointers", "Sliding Window"]);
    expect(byId("grind-75").sections.map((s) => s.name)).toEqual(Array.from({ length: 8 }, (_, i) => `Week ${i + 1}`));
    expect(byId("leetcode-75").sections[0].name).toBe("Array / String");
    // CP-31: 31 problems per rating step, each rated exactly that on Codeforces.
    const cp = byId("cp-31");
    expect(cp.sections.length).toBe(12);
    for (const sec of cp.sections) {
      const rating = sec.name.replace("Rating ", "");
      expect(sec.problems.length, sec.name).toBe(31);
      for (const p of sec.problems) expect(p.difficulty, `${sec.name} / ${p.title}`).toBe(rating);
    }
    expect(byId("sql-50").sections.flatMap((s) => s.problems).every((p) => p.platform === "leetcode")).toBe(true);
    for (const s of SHEETS_B.filter((x) => x.category === "Competitive programming"))
      expect(s.sections.flatMap((x) => x.problems).every((p) => p.platform === "codeforces"), s.id).toBe(true);
  });
});
