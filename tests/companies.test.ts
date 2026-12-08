import { describe, expect, it } from "vitest";
import {
  alsoAskedAt,
  buildDirectory,
  compactKey,
  countBy,
  filterCompanyProblems,
  interviewLinks,
  mergeProblems,
  normalizeGfgProblem,
  parseAccuracy,
  relatedCompanies,
  searchDirectory,
  slugify,
  sortCompanyProblems,
  tidyTopic,
  type GfgRawProblem,
  type GfgTag,
  type LcCompany,
} from "@/lib/companies";
import { parseQuestionUrl } from "@/lib/questions";

// Shapes copied from practiceapi.geeksforgeeks.org/api/vr/problems/tags/ and LeetCode's companyTags.
const GFG_TAGS: GfgTag[] = [
  { type: "T", count: 758, tag: "Arrays", classification: "Data Structures" },
  { type: "C", count: 591, tag: "Amazon", classification: "Trending" },
  { type: "C", count: 51, tag: "Facebook", classification: "Others" },
  { type: "C", count: 52, tag: "D-E-Shaw", classification: "Others" },
  { type: "C", count: 3, tag: "DE Shaw", classification: "Others" },
  { type: "C", count: 62, tag: "Walmart", classification: "Others" },
  { type: "C", count: 7, tag: "Twitter", classification: "Others" },
  { type: "C", count: 16, tag: "TCS", classification: "Others" },
  { type: "C", count: 6, tag: "24*7 Innovation Labs", classification: "Others" },
  { type: "C", count: 0, tag: "Ghost", classification: "Others" },
];
const LC: LcCompany[] = [
  { name: "Amazon", slug: "amazon", questionCount: 2013 },
  { name: "Meta", slug: "facebook", questionCount: 1379 },
  { name: "DE Shaw", slug: "de-shaw", questionCount: 105 },
  { name: "Walmart Labs", slug: "walmart-labs", questionCount: 125 },
  { name: "X", slug: "twitter", questionCount: 51 },
  { name: "tcs", slug: "tcs", questionCount: 257 },
  { name: "Stripe", slug: "stripe", questionCount: 40 },
  { name: "Tiny", slug: "tiny", questionCount: 0 },
];

const RAW: GfgRawProblem[] = [
  {
    problem_name: "Indexes of Subarray Sum",
    slug: "subarray-with-given-sum-1587115621",
    difficulty: "Medium",
    accuracy: "16.5%",
    all_submissions: 1957526,
    problem_url: "https://www.geeksforgeeks.org/problems/subarray-with-given-sum-1587115621/1",
    tags: { company_tags: ["Amazon", "Facebook", "Google", "Visa"], topic_tags: ["Arrays", "Prefix Sum", "sliding-window", "CPP"] },
  },
  {
    problem_name: "Kadane's Algorithm",
    slug: "kadanes-algorithm-1587115620",
    difficulty: "Medium",
    accuracy: "36.28%",
    all_submissions: 1200000,
    problem_url: "https://www.geeksforgeeks.org/problems/kadanes-algorithm-1587115620/1?utm=x",
    tags: { company_tags: ["Amazon", "D-E-Shaw", "DE Shaw"], topic_tags: ["Arrays", "Dynamic Programming", "Kadane"] },
  },
  {
    problem_name: "Missing in Array",
    slug: "missing-number-in-array1416",
    difficulty: "Easy",
    accuracy: 29.59,
    all_submissions: 900000,
    tags: { company_tags: ["Amazon"], topic_tags: ["Arrays", "Hash", "Bit Magic", "python-loops"] },
  },
  { problem_name: "", slug: "broken" },
];

describe("slugs and names", () => {
  it("slugifies and compacts company names", () => {
    expect(slugify("Morgan Stanley")).toBe("morgan-stanley");
    expect(slugify("24*7 Innovation Labs")).toBe("247-innovation-labs");
    expect(slugify("Media.net")).toBe("medianet");
    expect(slugify("AT&T")).toBe("at-and-t");
    expect(compactKey("D-E-Shaw")).toBe(compactKey("DE Shaw"));
  });
});

describe("buildDirectory", () => {
  const dir = buildDirectory(GFG_TAGS, LC);
  const by = (slug: string) => dir.find((c) => c.slug === slug);

  it("uses LeetCode slugs so company links line up", () => {
    expect(by("amazon")).toMatchObject({ name: "Amazon", gfgTags: ["Amazon"], gfgCount: 591, lcSlug: "amazon", lcCount: 2013 });
    expect(by("facebook")).toMatchObject({ name: "Meta", gfgTags: ["Facebook"], lcCount: 1379 });
    expect(by("facebook")!.aliases).toContain("Facebook");
  });

  it("merges GFG tags that name the same company", () => {
    expect(by("de-shaw")).toMatchObject({ gfgTags: ["D-E-Shaw", "DE Shaw"], gfgCount: 55, lcCount: 105 });
    expect(by("walmart-labs")).toMatchObject({ gfgTags: ["Walmart"], lcCount: 125 });
  });

  it("prefers readable names over lowercase or one-letter LeetCode names", () => {
    expect(by("twitter")!.name).toBe("Twitter");
    expect(by("tcs")!.name).toBe("TCS");
  });

  it("keeps GFG-only and LeetCode-only companies, skipping empty ones and topic tags", () => {
    expect(by("247-innovation-labs")).toMatchObject({ gfgCount: 6, lcSlug: undefined });
    expect(by("stripe")).toMatchObject({ gfgCount: 0, gfgTags: [], lcCount: 40 });
    expect(by("tiny")).toBeUndefined();
    expect(by("ghost")).toBeUndefined();
    expect(by("arrays")).toBeUndefined();
  });

  it("orders companies with public lists first, by size", () => {
    expect(dir.map((c) => c.slug).slice(0, 3)).toEqual(["amazon", "walmart-labs", "de-shaw"]);
    expect(dir[dir.length - 1].gfgCount).toBe(0);
  });

  it("searches names, slugs and aliases", () => {
    expect(searchDirectory(dir, "facebook").map((c) => c.slug)).toEqual(["facebook"]);
    expect(searchDirectory(dir, "d.e. shaw").map((c) => c.slug)).toEqual(["de-shaw"]);
    expect(searchDirectory(dir, "")).toHaveLength(dir.length);
  });

  it("resolves 'also asked at' chips without repeating the company or merged tags", () => {
    const related = relatedCompanies(mergeProblems([RAW]), dir);
    expect(related["DE Shaw"]).toEqual({ slug: "de-shaw", name: "DE Shaw" });
    expect(related.Facebook).toEqual({ slug: "facebook", name: "Meta" });
    const amazon = by("amazon")!;
    expect(alsoAskedAt(["Amazon", "D-E-Shaw", "DE Shaw", "Google"], amazon, related)).toEqual([
      { slug: "de-shaw", name: "DE Shaw" },
      { slug: "", name: "Google" },
    ]);
  });
});

describe("GFG problem normalisation", () => {
  it("parses accuracy strings", () => {
    expect(parseAccuracy("16.5%")).toBe(16.5);
    expect(parseAccuracy(29.594)).toBe(29.59);
    expect(parseAccuracy("n/a")).toBe(0);
    expect(parseAccuracy(140)).toBe(100);
  });

  it("maps GFG topics onto the shared vocabulary and drops language tags", () => {
    expect(tidyTopic("sliding-window")).toBe("Sliding Window");
    expect(tidyTopic("two-pointer-algorithm")).toBe("Two Pointers");
    expect(tidyTopic("Hash")).toBe("Hashing");
    expect(tidyTopic("Bit Magic")).toBe("Bit Manipulation");
    expect(tidyTopic("Tree")).toBe("Trees");
    expect(tidyTopic("CPP")).toBeNull();
    expect(tidyTopic("python-loops")).toBeNull();
    expect(tidyTopic("Java-Collections")).toBeNull();
  });

  it("normalises a problem with a canonical URL the tracker understands", () => {
    const p = normalizeGfgProblem(RAW[1])!;
    expect(p).toMatchObject({ id: "kadanes-algorithm-1587115620", accuracy: 36.28, submissions: 1200000, difficulty: "Medium" });
    expect(p.url).toBe("https://www.geeksforgeeks.org/problems/kadanes-algorithm-1587115620/1");
    expect(parseQuestionUrl(p.url)?.key).toBe(`gfg:${p.id}`);
    expect(p.topics).toEqual(["Arrays", "Dynamic Programming"]);
  });

  it("builds a URL when GFG omits one, and rejects broken rows", () => {
    expect(normalizeGfgProblem(RAW[2])!.url).toBe("https://www.geeksforgeeks.org/problems/missing-number-in-array1416/1");
    expect(normalizeGfgProblem(RAW[3])).toBeNull();
  });

  it("merges pages from several tags without duplicates, most submitted first", () => {
    const merged = mergeProblems([RAW, [RAW[1], RAW[0]]]);
    expect(merged.map((p) => p.id)).toEqual(["subarray-with-given-sum-1587115621", "kadanes-algorithm-1587115620", "missing-number-in-array1416"]);
  });
});

describe("company problem filters", () => {
  const list = mergeProblems([RAW]);

  it("filters by difficulty, topic, search words and solved set", () => {
    expect(filterCompanyProblems(list, { difficulty: "Easy" }).map((p) => p.id)).toEqual(["missing-number-in-array1416"]);
    expect(filterCompanyProblems(list, { topic: "Dynamic Programming" })).toHaveLength(1);
    expect(filterCompanyProblems(list, { q: "array missing" })).toHaveLength(1);
    expect(filterCompanyProblems(list, { hide: new Set([list[0].url]) })).toHaveLength(2);
  });

  it("sorts by submissions, accuracy (hardest first) and title", () => {
    expect(sortCompanyProblems(list, "hardest").map((p) => p.accuracy)).toEqual([16.5, 29.59, 36.28]);
    expect(sortCompanyProblems(list, "title")[0].title).toBe("Indexes of Subarray Sum");
    expect(sortCompanyProblems(list, "submissions")[0].submissions).toBe(1957526);
  });

  it("counts topic facets", () => {
    expect(countBy(list.flatMap((p) => p.topics))[0]).toEqual({ name: "Arrays", count: 3 });
  });
});

describe("links out", () => {
  it("encodes the company in interview-experience searches", () => {
    const l = interviewLinks("Morgan Stanley");
    expect(l.leetcode).toContain("query=Morgan%20Stanley");
    expect(l.gfg).toBe("https://www.geeksforgeeks.org/search/?gq=Morgan%20Stanley%20interview%20experience");
  });
});
