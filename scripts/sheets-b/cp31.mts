// Builds the TLE Eliminators CP-31 sheet: 31 Codeforces problems for each rating 800 → 1900.
//
// TLE Eliminators serves the official list only through its own app, so this reads a public
// GitHub mirror that stores it as one "contestId:index" file per rating (abhay-byte/DSA). The
// mirror was cross-checked against a second public mirror (Devansh-Sabharwal/Codeforces-TLEs-CP-31,
// solutions whose headers carry the problem link): 121 of 124 overlapping entries agreed in the
// same position; the other three are the ambiguous "G" indexes resolved below and one typo in
// the second mirror. Every problem is validated against Codeforces problemset.problems.
// Run: npx tsx scripts/sheets-b/cp31.mts
import type { Sheet, SheetProblem } from "../../src/lib/tracker";
import { Report, codeforcesProblem, codeforcesProblemset, fetchPage, makeSheet, writeSheet, type SheetMeta } from "./lib.mts";

const MIRROR = "https://raw.githubusercontent.com/abhay-byte/DSA/main/questions/CP-31";
const RATINGS = [800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900];

/**
 * The mirror writes some split problems without the 1/2 suffix. Resolved from the second mirror's
 * solution headers: 1807G is "Subsequence Addition (Hard Version)", 1791G is "Teleporters (Easy Version)".
 */
const AMBIGUOUS: Record<string, string> = { "1807:G": "G2", "1791:G": "G1" };

const meta: SheetMeta = {
  id: "cp-31",
  title: "CP-31 Sheet",
  description: "Thirty-one hand-picked Codeforces problems at every rating from 800 to 1900, for climbing one rating step at a time.",
  author: "TLE Eliminators (Priyansh Agarwal)",
  sourceUrl: "https://www.tle-eliminators.com/cp-sheet",
  category: "Competitive programming",
};

const report = new Report();
const set = await codeforcesProblemset();
const sections: Sheet["sections"] = [];
for (const rating of RATINGS) {
  const lines = (await fetchPage(`${MIRROR}/rating_${rating}.txt`))
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length !== 31) report.issue(`cp-31 / ${rating}: mirror lists ${lines.length} problems, expected 31`);
  const problems: SheetProblem[] = [];
  for (const line of lines) {
    const m = line.match(/^(\d+)\s*:\s*([A-Za-z]\d?)$/);
    if (!m) {
      report.issue(`cp-31 / ${rating}: unparseable line "${line}"`);
      continue;
    }
    let index = m[2].toUpperCase();
    const fix = AMBIGUOUS[`${m[1]}:${index}`];
    if (fix) index = fix;
    else if (!set.has(`${m[1]}${index}`)) {
      // Unknown split problem not covered above: take the half whose rating matches the section.
      const halves = ["1", "2"].map((s) => set.get(`${m[1]}${index}${s}`)).filter((p) => p?.rating === rating);
      const half = halves[0];
      if (halves.length > 1) report.issue(`cp-31 / ${rating}: ${line} is ambiguous (both halves rated ${rating}); add it to AMBIGUOUS`);
      else if (half) {
        report.note(`cp-31 / ${rating}: ${line} resolved to ${half.contestId}${half.index} by rating`);
        index = half.index;
      }
    }
    const p = await codeforcesProblem(Number(m[1]), index, report, `cp-31 / ${rating}`);
    if (!p) continue;
    if (p.difficulty !== String(rating)) report.note(`cp-31 / ${rating}: ${p.title} is rated ${p.difficulty ?? "unrated"} on Codeforces`);
    problems.push(p);
  }
  sections.push({ name: `Rating ${rating}`, problems });
}
writeSheet(makeSheet(meta, sections, report), 372);
report.print();
