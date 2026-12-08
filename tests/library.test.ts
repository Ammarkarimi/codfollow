import { describe, expect, it } from "vitest";
import {
  atcoderSeries,
  clipAtcoderDifficulty,
  filterLibrary,
  libraryQueryString,
  normalizeAtcoder,
  normalizeCodeforces,
  normalizeLeetcode,
  paginate,
  parseLibraryQuery,
  queryLibrary,
  sample,
  sortLibrary,
  tagFacets,
  type LibraryData,
  type LibraryQuery,
} from "@/lib/library";
import { parseQuestionUrl } from "@/lib/questions";

const LC_RAW = [
  { frontendQuestionId: "2", title: "Add Two Numbers", titleSlug: "add-two-numbers", difficulty: "Medium", acRate: 49.76, paidOnly: false, topicTags: [{ name: "Linked List" }, { name: "Math" }] },
  { frontendQuestionId: "1", title: "Two Sum", titleSlug: "two-sum", difficulty: "Easy", acRate: 58.2014, paidOnly: false, topicTags: [{ name: "Array" }, { name: "Hash Table" }] },
  // problemsetQuestionListV2 shape: upper-case difficulty, fractional acRate
  { questionFrontendId: "156", title: "Binary Tree Upside Down", titleSlug: "binary-tree-upside-down", difficulty: "MEDIUM", acRate: 0.6421, paidOnly: true, topicTags: [{ name: "Tree" }] },
  { frontendQuestionId: "4", title: "Median of Two Sorted Arrays", titleSlug: "median-of-two-sorted-arrays", difficulty: "Hard", acRate: 43.1, paidOnly: false, topicTags: [{ name: "Array" }, { name: "Binary Search" }] },
  { frontendQuestionId: "1", title: "Two Sum", titleSlug: "two-sum", difficulty: "Easy", acRate: 58.2, paidOnly: false, topicTags: [] },
];

const CF_PROBLEMS = [
  { contestId: 1, index: "A", name: "Theatre Square", rating: 1000, tags: ["math"] },
  { contestId: 2294, index: "F", name: "Homecoming", tags: ["dp", "trees"] },
  { contestId: 2294, index: "B1", name: "Easy Version", rating: 1200, tags: ["greedy"] },
  { contestId: 2294, index: "A", name: "Domino String", rating: 800, tags: ["greedy"] },
  { index: "A", name: "No contest", rating: 800, tags: [] },
];
const CF_STATS = [
  { contestId: 1, index: "A", solvedCount: 200000 },
  { contestId: 2294, index: "A", solvedCount: 10756 },
  { contestId: 2294, index: "B1", solvedCount: 5000 },
  { contestId: 2294, index: "F", solvedCount: 169 },
];

const AC_PROBLEMS = [
  { id: "abc138_a", contest_id: "abc138", problem_index: "A", name: "Red or Not", title: "A. Red or Not", solver_count: 15000 },
  { id: "abc138_f", contest_id: "abc138", problem_index: "F", name: "Coincidence", title: "F. Coincidence", solver_count: 900 },
  { id: "agc013_f", contest_id: "agc013", problem_index: "F", name: "Two Faced Cards", title: "F. Two Faced Cards", solver_count: 305 },
  { id: "adt_all_20240101_1_a", contest_id: "adt_all_20240101_1", problem_index: "A", name: "Copy", solver_count: 10 },
  { id: "typical90_a", contest_id: "typical90", problem_index: "001", name: "Yokan Party", solver_count: 3000 },
];
const AC_MODELS = { abc138_a: { difficulty: -848 }, abc138_f: { difficulty: 2421 }, agc013_f: { difficulty: 3905 } };
const AC_STARTS = { abc138: 1566043200, agc013: 1491055200, typical90: 1617462000 };

const lc = normalizeLeetcode(LC_RAW);
const cf = normalizeCodeforces(CF_PROBLEMS, CF_STATS);
const ac = normalizeAtcoder(AC_PROBLEMS, AC_MODELS, AC_STARTS);
const q = (over: Partial<LibraryQuery> = {}): LibraryQuery => ({ ...parseLibraryQuery(new URLSearchParams()), ...over });

describe("normalisation", () => {
  it("normalises LeetCode from either GraphQL shape, de-duplicated and in number order", () => {
    expect(lc.map((p) => p.code)).toEqual(["1", "2", "4", "156"]);
    expect(lc[0]).toEqual({
      id: "two-sum",
      source: "leetcode",
      code: "1",
      title: "Two Sum",
      url: "https://leetcode.com/problems/two-sum/",
      difficulty: "Easy",
      tags: ["Array", "Hash Table"],
      acRate: 58.2,
      paidOnly: false,
    });
    expect(lc[3]).toMatchObject({ difficulty: "Medium", acRate: 64.2, paidOnly: true });
  });

  it("normalises Codeforces newest first, with solver counts and canonical URLs", () => {
    expect(cf.map((p) => p.code)).toEqual(["2294A", "2294B1", "2294F", "1A"]);
    expect(cf[2]).toMatchObject({ rating: undefined, solvedCount: 169, url: "https://codeforces.com/problemset/problem/2294/F" });
    expect(parseQuestionUrl(cf[1].url)?.key).toBe("codeforces:2294B1");
  });

  it("normalises AtCoder with clipped difficulty, series tags and no ADT copies", () => {
    expect(ac.map((p) => p.id)).toEqual(["typical90_a", "abc138_a", "abc138_f", "agc013_f"]);
    expect(ac.find((p) => p.id === "abc138_a")).toMatchObject({ code: "ABC138 A", rating: clipAtcoderDifficulty(-848), tags: ["ABC"], solvedCount: 15000 });
    expect(ac.find((p) => p.id === "typical90_a")).toMatchObject({ rating: undefined, tags: ["Other"] });
    expect(parseQuestionUrl(ac[1].url)?.key).toBe("atcoder:abc138_a");
  });

  it("clips low AtCoder difficulties like AtCoder Problems does", () => {
    expect(clipAtcoderDifficulty(1200)).toBe(1200);
    expect(clipAtcoderDifficulty(400)).toBe(400);
    expect(clipAtcoderDifficulty(0)).toBe(147);
    expect(clipAtcoderDifficulty(-848)).toBeGreaterThan(0);
  });

  it("buckets AtCoder contests into series", () => {
    expect(["abc300", "ARC170", "agc001", "ahc030", "awc0216", "past202104", "joi2024yo1a", "typical90"].map(atcoderSeries)).toEqual([
      "ABC", "ARC", "AGC", "AHC", "AWC", "PAST", "JOI", "Other",
    ]);
  });
});

describe("query parsing", () => {
  it("sanitises unknown values to defaults", () => {
    expect(parseLibraryQuery(new URLSearchParams("source=hackerrank&sort=weird&page=-3&difficulty=Brutal&min=abc"))).toEqual({
      source: "leetcode", q: "", tag: "", difficulty: "", min: undefined, max: undefined, sort: "default", page: 1, free: false,
    });
  });

  it("round-trips through the query string and omits defaults", () => {
    const parsed = parseLibraryQuery({ source: "codeforces", q: " dp ", tag: "dp", min: "1200", max: "1600", sort: "hard", page: "3" });
    expect(parsed).toMatchObject({ source: "codeforces", q: "dp", min: 1200, max: 1600, sort: "hard", page: 3 });
    expect(parseLibraryQuery(new URLSearchParams(libraryQueryString(parsed)))).toEqual(parsed);
    expect(libraryQueryString(q())).toBe("");
  });
});

describe("filter, sort, paginate", () => {
  it("filters by difficulty, Premium, tag and search words", () => {
    expect(filterLibrary(lc, q({ difficulty: "Medium" })).map((p) => p.code)).toEqual(["2", "156"]);
    expect(filterLibrary(lc, q({ free: true }))).toHaveLength(3);
    expect(filterLibrary(lc, q({ tag: "Array" })).map((p) => p.code)).toEqual(["1", "4"]);
    expect(filterLibrary(lc, q({ q: "two sorted" })).map((p) => p.code)).toEqual(["4"]);
    expect(filterLibrary(lc, q({ q: "156" })).map((p) => p.code)).toEqual(["156"]);
  });

  it("filters ratings inclusively and drops unrated problems from a range", () => {
    expect(filterLibrary(cf, q({ min: 800, max: 1000 })).map((p) => p.code)).toEqual(["2294A", "1A"]);
    expect(filterLibrary(cf, q({ min: 1100 })).map((p) => p.code)).toEqual(["2294B1"]);
  });

  it("sorts easiest / hardest with unrated last, by popularity and by title", () => {
    expect(sortLibrary(cf, "easy").map((p) => p.code)).toEqual(["2294A", "1A", "2294B1", "2294F"]);
    expect(sortLibrary(cf, "hard").map((p) => p.code)).toEqual(["2294B1", "1A", "2294A", "2294F"]);
    expect(sortLibrary(lc, "easy").map((p) => p.code)).toEqual(["1", "156", "2", "4"]);
    expect(sortLibrary(cf, "popular")[0].code).toBe("1A");
    expect(sortLibrary(lc, "title")[0].title).toBe("Add Two Numbers");
    expect(sortLibrary(cf, "default")).toBe(cf);
  });

  it("counts tag facets", () => {
    expect(tagFacets(cf)[0]).toEqual({ name: "greedy", count: 2 });
  });

  it("paginates and clamps the page number", () => {
    const items = Array.from({ length: 120 }, (_, i) => i);
    expect(paginate(items, 1)).toMatchObject({ page: 1, pages: 3, total: 120 });
    expect(paginate(items, 3).items).toEqual(items.slice(100));
    expect(paginate(items, 99).page).toBe(3);
    expect(paginate([], 5)).toEqual({ items: [], page: 1, pages: 1, total: 0 });
  });

  it("computes tag facets over every filter except the tag itself", () => {
    const data: LibraryData = { source: "codeforces", items: cf, fetchedAt: "2026-12-07T00:00:00.000Z" };
    const r = queryLibrary(data, q({ source: "codeforces", tag: "math" }));
    expect(r.items.map((p) => p.code)).toEqual(["1A"]);
    expect(r).toMatchObject({ total: 1, pages: 1, pageSize: 50, sourceTotal: 4 });
    expect(r.tags.map((t) => t.name)).toContain("greedy");
  });
});

describe("sample", () => {
  it("draws without replacement and respects n", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const s = sample([1, 2, 3, 4, 5, 6], 4, rand);
    expect(s).toHaveLength(4);
    expect(new Set(s).size).toBe(4);
    expect(sample([1, 2], 10)).toHaveLength(2);
  });
});
