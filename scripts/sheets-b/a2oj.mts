// Builds the classic A2OJ Codeforces ladders (Ahmed Aly's A2 Online Judge; the site is offline,
// so the ladder pages are read from the static mirror earthshakira/a2oj-clientside via jsDelivr).
//
// - The 11 rating ladders (ladders 11–21, 100 problems each) become one sheet per ladder: they are
//   meant to be picked by current rating and overlap heavily (289 shared problems), so merging
//   them would list problems twice.
// - The 7 division ladders (Div. 2 A–E, Div. 1 D–E; ladders 4–10) become one sheet with a
//   section per ladder.
// The 200-problem "extra" ladders (22–32) are left out to keep the total reasonable.
// Run: npx tsx scripts/sheets-b/a2oj.mts
import type { Sheet, SheetProblem } from "../../src/lib/tracker";
import {
  Report,
  codeforcesProblem,
  fetchPage,
  makeSheet,
  parseCodeforcesLink,
  writeSheet,
  type SheetMeta,
} from "./lib.mts";

const MIRROR = "https://cdn.jsdelivr.net/gh/earthshakira/a2oj-clientside@master/server";
const MIRROR_PAGES = "https://earthshakira.github.io/a2oj-clientside/server";
const AUTHOR = "Ahmed Aly (A2 Online Judge)";
const CATEGORY = "Competitive programming";

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();

async function ladder(n: number, report: Report): Promise<{ name: string; problems: SheetProblem[] }> {
  const html = await fetchPage(`${MIRROR}/Ladder${n}.html`);
  const name = decode(html.match(/Ladder Name: <\/b>\s*\d+\s*-\s*([^\n<]+)/)?.[1] ?? `Ladder ${n}`);
  const rows = [
    ...html.matchAll(/<tr>\s*<td>(\d+)<\/td>\s*<td><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/td>\s*<td>([^<]*)<\/td>/g),
  ];
  if (rows.length !== 100) report.issue(`A2OJ ladder ${n} (${name}): ${rows.length} rows, expected 100`);
  const problems: SheetProblem[] = [];
  for (const [, , href, title, judge] of rows) {
    const ref = parseCodeforcesLink(href);
    if (!ref || judge.trim() !== "Codeforces") {
      report.issue(`A2OJ ladder ${n}: not a Codeforces problem: ${decode(title)} (${href})`);
      continue;
    }
    const p = await codeforcesProblem(ref.contestId, ref.index, report, `A2OJ ladder ${n} / ${decode(title)}`, decode(title));
    if (p) problems.push(p);
  }
  console.log(`ladder ${n}: ${name}: ${problems.length} problems`);
  return { name, problems };
}

const report = new Report();
const written: Record<string, number> = {};

// Rating ladders: one sheet each.
const RATING_LADDERS: { n: number; id: string; range: string; band: string }[] = [
  { n: 11, id: "a2oj-ladder-under-1300", range: "Rating < 1300", band: "beginners and anyone rated below 1300" },
  { n: 12, id: "a2oj-ladder-1300-1399", range: "Rating 1300–1399", band: "Codeforces ratings 1300–1399" },
  { n: 13, id: "a2oj-ladder-1400-1499", range: "Rating 1400–1499", band: "Codeforces ratings 1400–1499" },
  { n: 14, id: "a2oj-ladder-1500-1599", range: "Rating 1500–1599", band: "Codeforces ratings 1500–1599" },
  { n: 15, id: "a2oj-ladder-1600-1699", range: "Rating 1600–1699", band: "Codeforces ratings 1600–1699" },
  { n: 16, id: "a2oj-ladder-1700-1799", range: "Rating 1700–1799", band: "Codeforces ratings 1700–1799" },
  { n: 17, id: "a2oj-ladder-1800-1899", range: "Rating 1800–1899", band: "Codeforces ratings 1800–1899" },
  { n: 18, id: "a2oj-ladder-1900-1999", range: "Rating 1900–1999", band: "Codeforces ratings 1900–1999" },
  { n: 19, id: "a2oj-ladder-2000-2099", range: "Rating 2000–2099", band: "Codeforces ratings 2000–2099" },
  { n: 20, id: "a2oj-ladder-2100-2199", range: "Rating 2100–2199", band: "Codeforces ratings 2100–2199" },
  { n: 21, id: "a2oj-ladder-2200-plus", range: "Rating ≥ 2200", band: "experienced coders rated 2200 and above" },
];
for (const { n, id, range, band } of RATING_LADDERS) {
  const l = await ladder(n, report);
  const meta: SheetMeta = {
    id,
    title: `A2OJ Ladder: ${range}`,
    description: `A2OJ's classic 100-problem Codeforces ladder for ${band}, ordered from most to least solved.`,
    author: AUTHOR,
    sourceUrl: `${MIRROR_PAGES}/Ladder${n}.html`,
    category: CATEGORY,
  };
  const sheet: Sheet = makeSheet(meta, [{ name: range, problems: l.problems }], report);
  written[id] = writeSheet(sheet);
}

// Division ladders: one sheet, a section per ladder.
const DIVISION_LADDERS: [number, string][] = [
  [4, "Div. 2 A"],
  [5, "Div. 2 B"],
  [6, "Div. 2 C"],
  [7, "Div. 2 D"],
  [8, "Div. 2 E"],
  [9, "Div. 1 D"],
  [10, "Div. 1 E"],
];
const sections: Sheet["sections"] = [];
for (const [n, name] of DIVISION_LADDERS) sections.push({ name, problems: (await ladder(n, report)).problems });
const division: SheetMeta = {
  id: "a2oj-division-ladders",
  title: "A2OJ Division Ladders",
  description: "A2OJ's seven 100-problem Codeforces ladders by contest slot, from Div. 2 A up to Div. 1 E, each ordered by how often it was solved.",
  author: AUTHOR,
  sourceUrl: `${MIRROR_PAGES}/Ladders.html`,
  category: CATEGORY,
};
written[division.id] = writeSheet(makeSheet(division, sections, report));

console.log(written);
report.print();
