import { describe, expect, it } from "vitest";
import { ALL_SHEETS, sheetSummaries } from "@/data/sheets";
import { SHEETS_A } from "@/data/sheets/registry-a";
import { parseQuestionUrl } from "@/lib/questions";
import { canonicalUrl, readJsonValue, rscPayload, tufPracticeUrl, tufSyllabus } from "../scripts/sheets-a/parse";

/** Expected size of each sheet: the source's count, minus entries with no practice problem. */
const BALLPARK: Record<string, [number, number]> = {
  "striver-a2z": [420, 470],
  "striver-180": [170, 185],
  "striver-150": [140, 155],
  "striver-75": [70, 80],
  "love-babbar-450": [380, 450],
  "apna-college-375": [300, 420],
  "arsh-goyal-dsa": [250, 310],
  "fraz-leadcoding": [280, 330],
};

const count = (s: (typeof SHEETS_A)[number]) => s.sections.reduce((n, x) => n + x.problems.length, 0);

describe("workstream A sheets", () => {
  it("registers every expected sheet once, with ids unique across all built-in sheets", () => {
    expect(SHEETS_A.map((s) => s.id).sort()).toEqual(Object.keys(BALLPARK).sort());
    const ids = ALL_SHEETS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const sheet of SHEETS_A) {
    describe(sheet.id, () => {
      it("has attribution and metadata", () => {
        expect(sheet.title.length).toBeGreaterThan(3);
        expect(sheet.description.length).toBeGreaterThan(20);
        expect(sheet.author).toBeTruthy();
        expect(sheet.sourceUrl).toMatch(/^https:\/\//);
        expect(sheet.category).toBe("DSA sheets");
      });

      it("has non-empty, uniquely named sections", () => {
        expect(sheet.sections.length).toBeGreaterThan(0);
        for (const s of sheet.sections) {
          expect(s.name.trim()).not.toBe("");
          expect(s.problems.length).toBeGreaterThan(0);
        }
        expect(new Set(sheet.sections.map((s) => s.name)).size).toBe(sheet.sections.length);
      });

      it("has a problem count in the expected ballpark", () => {
        const [lo, hi] = BALLPARK[sheet.id];
        const n = count(sheet);
        expect(n).toBeGreaterThanOrEqual(lo);
        expect(n).toBeLessThanOrEqual(hi);
      });

      it("links every problem to a valid http(s) URL, once", () => {
        const urls = sheet.sections.flatMap((s) => s.problems.map((p) => p.url));
        for (const url of urls) {
          const u = new URL(url);
          expect(["http:", "https:"]).toContain(u.protocol);
        }
        expect(new Set(urls).size).toBe(urls.length);
      });

      it("stores only names, links, difficulty and tags, in canonical form", () => {
        for (const s of sheet.sections)
          for (const p of s.problems) {
            expect(Object.keys(p).every((k) => ["title", "url", "difficulty", "platform", "tags"].includes(k))).toBe(true);
            expect(p.title.trim()).toBe(p.title);
            expect(p.title.length).toBeGreaterThan(1);
            expect(p.title.length).toBeLessThan(140);
            if (p.difficulty) expect(["Easy", "Medium", "Hard"]).toContain(p.difficulty);
            // The tracker normalises URLs the same way, so ticks and the revision queue line up.
            const parsed = parseQuestionUrl(p.url);
            expect(parsed?.platform).toBe(p.platform);
            if (p.platform !== "other") expect(parsed?.url).toBe(p.url);
            if (p.platform === "leetcode") expect(p.url).toMatch(/^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/);
            if (p.platform === "gfg") expect(p.url).toMatch(/^https:\/\/www\.geeksforgeeks\.org\/problems\/[^/]+\/1$/);
          }
      });
    });
  }

  it("keeps A2Z's steps as section groups", () => {
    const a2z = SHEETS_A.find((s) => s.id === "striver-a2z")!;
    const steps = new Set(a2z.sections.map((s) => s.name.split(" · ")[0]));
    expect([...steps][0]).toMatch(/^Step 1: /);
    expect(steps.size).toBeGreaterThanOrEqual(15);
  });

  it("summarises sheets with totals for the /sheets page", () => {
    const sum = sheetSummaries().find((s) => s.id === "striver-a2z")!;
    expect(sum.total).toBe(count(SHEETS_A.find((s) => s.id === "striver-a2z")!));
    expect(sum).not.toHaveProperty("problems");
  });
});

describe("sheet builder helpers", () => {
  it("canonicalises judge URLs", () => {
    expect(canonicalUrl("https://www.codingninjas.com/codestudio/problems/reverse-the-array_1262298?topList=x")).toBe(
      "https://www.naukri.com/code360/problems/reverse-the-array_1262298",
    );
    expect(canonicalUrl("https://www.interviewbit.com/problems/matrix-median/?ref=x")).toBe("https://www.interviewbit.com/problems/matrix-median/");
    expect(canonicalUrl("http://www.spoj.com/problems/aggrcow")).toBe("https://www.spoj.com/problems/AGGRCOW/");
    expect(tufPracticeUrl("pow(x,n)")).toBe("https://takeuforward.org/practice/dsa/pow(x%2Cn)");
  });

  it("reads a JSON value out of surrounding text without evaluating it", () => {
    const text = 'x = {"a":[1,{"b":"}]"}],"c":"\\"{"} tail';
    expect(readJsonValue(text, text.indexOf("{"))).toEqual({ a: [1, { b: "}]" }], c: '"{' });
  });

  it("decodes takeuforward's column-packed syllabus from the RSC payload", () => {
    const payload =
      '0:{"info":{"id":1,"name":"Demo sheet"},"sheet_syllabus":{"fields":[["id","slug","type","label","children"],["id","slug","type","layoutType","label","leetcode_link","difficulty"]],' +
      '"rows":[[0,1,"arrays","category","Arrays ",[1,2]],[1,10,"two-sum","item","practice","Two Sum","https://leetcode.com/problems/two-sum/","basic"],[1,11,"intro","item","learning","Intro",null,null]],"roots":[0]}}';
    const html = `<script>self.__next_f.push([1,${JSON.stringify(payload.slice(0, 40))}])</script><script>self.__next_f.push([1,${JSON.stringify(payload.slice(40))}])</script>`;
    expect(rscPayload(html)).toBe(payload);
    const { name, tree } = tufSyllabus(html);
    expect(name).toBe("Demo sheet");
    expect(tree[0].label).toBe("Arrays");
    expect(tree[0].children?.map((c) => [c.slug, c.layoutType])).toEqual([
      ["two-sum", "practice"],
      ["intro", "learning"],
    ]);
    expect(tree[0].children?.[0].leetcode_link).toBe("https://leetcode.com/problems/two-sum/");
  });
});
