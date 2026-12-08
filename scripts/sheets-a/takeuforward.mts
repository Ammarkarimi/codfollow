// Striver's sheets from takeuforward.org (A2Z, 180 patterns, 75, 150).
// Run: npx tsx scripts/sheets-a/takeuforward.mts [a2z|180|75|150 …]
//
// Source: each sheet's public page on takeuforward.org/prep-hub. The syllabus (sections, problem
// names, difficulty, LeetCode link) is embedded in the server-rendered page. Theory lessons,
// videos and contests are skipped; every practice problem is kept, pointing at LeetCode when the
// sheet gives a LeetCode link and at the problem's takeuforward practice page otherwise.
//
// takeuforward retired two older lists and redirects their URLs:
//   /interviews/strivers-sde-sheet-top-coding-interview-problems → /prep-hub/strivers-180-master-dsa-patterns
//   /interview-sheets/strivers-79-last-moment-dsa-sheet-ace-interviews → /prep-hub/strivers-75-sheet
// so "Striver's 180" and "Striver's 75" are built as their current successors.
import type { Sheet } from "../../src/lib/tracker";
import {
  assemble,
  fetchText,
  Report,
  resolveAll,
  TUF_LEVEL,
  tufPracticeUrl,
  tufSyllabus,
  writeSheet,
  type RawEntry,
  type TufNode,
} from "./lib.mts";

interface TufSheet {
  key: string;
  slug: string;
  meta: Omit<Sheet, "sections" | "category">;
  /** Prefix top-level topics with "Step N:" (A2Z is a numbered learning path). */
  steps?: boolean;
}

const AUTHOR = "Striver (Raj Vikramaditya, takeuforward)";

const SHEETS: TufSheet[] = [
  {
    key: "a2z",
    slug: "strivers-a2z-dsa-sheet",
    steps: true,
    meta: {
      id: "striver-a2z",
      title: "Striver's A2Z DSA Sheet",
      description: "A step-by-step path from first programs to advanced graphs and DP, practised one topic at a time.",
      author: AUTHOR,
      sourceUrl: "https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet",
    },
  },
  {
    key: "180",
    slug: "strivers-180-master-dsa-patterns",
    meta: {
      id: "striver-180",
      title: "Striver's 180: Master DSA Patterns (SDE Sheet successor)",
      description: "The interview sheet takeuforward now serves in place of the SDE Sheet, grouped by topic and the pattern each problem teaches.",
      author: AUTHOR,
      sourceUrl: "https://takeuforward.org/prep-hub/strivers-180-master-dsa-patterns",
    },
  },
  {
    key: "150",
    slug: "strivers-150-master-patterns-in-dsa",
    meta: {
      id: "striver-150",
      title: "Striver's 150: Master Patterns in DSA",
      description: "A mid-length pattern sheet between Striver's 75 and 180, organised by topic and technique.",
      author: AUTHOR,
      sourceUrl: "https://takeuforward.org/prep-hub/strivers-150-master-patterns-in-dsa",
    },
  },
  {
    key: "75",
    slug: "strivers-75-sheet",
    meta: {
      id: "striver-75",
      title: "Striver's 75 (Last-moment revision, successor to the 79 sheet)",
      description: "A short last-week revision list with one strong problem per core pattern; it replaced Striver's 79 Last-Moment sheet.",
      author: AUTHOR,
      sourceUrl: "https://takeuforward.org/prep-hub/strivers-75-sheet",
    },
  },
];

async function build(def: TufSheet, practicePages: Set<string>) {
  const report = new Report(def.meta.id);
  const html = await fetchText(`https://takeuforward.org/prep-hub/${def.slug}`, { gapMs: 1000 });
  const { name, tree } = tufSyllabus(html);
  report.note(`source page title: ${name}`);

  const entries: RawEntry[] = [];
  let theory = 0;
  let contests = 0;
  const visit = (n: TufNode, path: string[]) => {
    if (n.type === "category") {
      for (const c of n.children ?? []) visit(c, [...path, n.label]);
      return;
    }
    if (n.type !== "item") {
      contests++;
      return;
    }
    if (n.layoutType !== "practice") {
      theory++;
      return;
    }
    const tufUrl = tufPracticeUrl(n.slug);
    if (!practicePages.has(n.slug)) report.issue(`takeuforward practice page missing from sitemap: ${n.slug}`);
    const difficulty = n.difficulty ? TUF_LEVEL[n.difficulty] : undefined;
    entries.push({
      title: n.label,
      links: [n.leetcode_link ?? "", tufUrl].filter(Boolean),
      difficulty,
      section: path.join(" · "),
      fallback: { title: n.label, url: tufUrl, difficulty, platform: "other" },
    });
  };
  tree.forEach((root, i) => {
    const label = def.steps ? `Step ${i + 1}: ${root.label}` : root.label;
    for (const c of root.children ?? []) visit(c, [label]);
  });

  const { resolved } = await resolveAll(entries, report);
  const sheet = assemble(def.meta, resolved, report);
  writeSheet(sheet, report, { practiceItems: entries.length, theorySkipped: theory, contestsSkipped: contests });
}

const wanted = new Set(process.argv.slice(2));
const sitemap = await fetchText("https://takeuforward.org/sitemap.xml", { gapMs: 1000 });
const practicePages = new Set(
  [...sitemap.matchAll(/<loc>https:\/\/takeuforward\.org\/practice\/dsa\/([^<]+)<\/loc>/g)].map((m) => decodeURIComponent(m[1])),
);
for (const def of SHEETS) if (!wanted.size || wanted.has(def.key)) await build(def, practicePages);
