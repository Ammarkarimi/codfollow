// Builds NeetCode 150, NeetCode 250 and Blind 75 from the problem list neetcode.io ships in its
// JavaScript bundle (each entry carries a pattern plus neetcode150 / neetcode250 / blind75 flags).
// Run: npx tsx scripts/sheets-b/neetcode.mts
import {
  Report,
  fetchPage,
  flushLeetcodeCache,
  groupBy,
  leetcodeProblem,
  makeSheet,
  unescapeJs,
  writeSheet,
  type SheetMeta,
} from "./lib.mts";
import type { SheetProblem } from "../../src/lib/tracker";

interface NcEntry {
  problem: string;
  pattern: string;
  link: string;
  difficulty?: string;
  flags: Set<string>;
}

/** Pulls every `{problem:"…",pattern:"…",link:"…",…}` object literal out of the minified bundle. */
export function extractNeetcodeEntries(js: string): NcEntry[] {
  const out: NcEntry[] = [];
  const re = /\{problem:"/g;
  for (let m = re.exec(js); m; m = re.exec(js)) {
    let depth = 0;
    let inStr = false;
    let j = m.index;
    for (; j < js.length; j++) {
      const c = js[j];
      if (inStr) {
        if (c === "\\") j++;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) break;
    }
    const body = js.slice(m.index + 1, j);
    const fields: Record<string, string> = {};
    for (const f of body.matchAll(/(\w+):"((?:[^"\\]|\\.)*)"/g)) {
      if (!(f[1] in fields)) fields[f[1]] = unescapeJs(f[2]);
    }
    const flags = new Set([...body.matchAll(/(\w+):!0/g)].map((f) => f[1]));
    if (fields.problem && fields.pattern && fields.link) {
      out.push({ problem: fields.problem, pattern: fields.pattern, link: fields.link, difficulty: fields.difficulty, flags });
    }
    re.lastIndex = j;
  }
  return out;
}

const html = await fetchPage("https://neetcode.io/practice");
const bundle = html.match(/src="(main\.[0-9a-f]+\.js)"/)?.[1];
if (!bundle) throw new Error("neetcode.io: main bundle not found in /practice HTML");
const entries = extractNeetcodeEntries(await fetchPage(`https://neetcode.io/${bundle}`));
console.log(`neetcode.io ${bundle}: ${entries.length} problem entries`);

const SHEETS: { flag: string; expected: number; meta: SheetMeta }[] = [
  {
    flag: "neetcode150",
    expected: 150,
    meta: {
      id: "neetcode-150",
      title: "NeetCode 150",
      description: "The Blind 75 grown to 150 LeetCode problems, laid out pattern by pattern in NeetCode's roadmap order.",
      author: "NeetCode (Navdeep Singh)",
      sourceUrl: "https://neetcode.io/practice",
      category: "Interview prep",
    },
  },
  {
    flag: "blind75",
    expected: 75,
    meta: {
      id: "blind-75",
      title: "Blind 75",
      description: "The original 75-question interview list from the Blind forum, grouped by NeetCode's patterns.",
      author: "Yangshun Tay (Blind post), grouped by NeetCode",
      sourceUrl: "https://www.teamblind.com/post/New-Year-Gift---Curated-List-of-Top-75-LeetCode-Questions-to-Save-Your-Time-OaM1orEU",
      category: "Interview prep",
    },
  },
  {
    flag: "neetcode250",
    expected: 250,
    meta: {
      id: "neetcode-250",
      title: "NeetCode 250",
      description: "NeetCode's broader 250-problem list that adds more practice per pattern on top of the NeetCode 150.",
      author: "NeetCode (Navdeep Singh)",
      sourceUrl: "https://neetcode.io/practice",
      category: "Interview prep",
    },
  },
];

const report = new Report();
for (const { flag, expected, meta } of SHEETS) {
  console.log(`\n${meta.title}`);
  const picked = entries.filter((e) => e.flags.has(flag));
  const sections = [];
  for (const [pattern, list] of groupBy(picked, (e) => e.pattern)) {
    const problems: SheetProblem[] = [];
    for (const e of list) {
      const p = await leetcodeProblem(e.link, report, `${meta.id} / ${pattern} / ${e.problem}`);
      if (p) problems.push(p);
    }
    sections.push({ name: pattern, problems });
  }
  writeSheet(makeSheet(meta, sections, report), expected);
}
flushLeetcodeCache();
report.print();
