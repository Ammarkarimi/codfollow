// Builds Grind 75 and Grind 169 from the question list the Tech Interview Handbook site ships in
// its Next.js chunks (a JSON array of 169 questions with priority, duration, topic, difficulty).
//
// Grind 75 reproduces the site's default schedule exactly: 8 weeks × 8 hours, questions taken in
// "all rounded" priority order while 1.96 × duration minutes still fit, then ordered by difficulty
// and split into weeks of 8 hours. Grind 169 is the full list ("all questions" mode) grouped by
// topic in the site's topic order, easiest first inside each topic.
// Run: npx tsx scripts/sheets-b/grind.mts
import {
  Report,
  fetchPage,
  flushLeetcodeCache,
  leetcodeProblem,
  makeSheet,
  unescapeJs,
  writeSheet,
  type SheetMeta,
} from "./lib.mts";
import type { Sheet, SheetProblem } from "../../src/lib/tracker";

interface GrindQuestion {
  slug: string;
  title: string;
  duration: number;
  difficulty: "Easy" | "Medium" | "Hard";
  priority: number;
  topic: string;
}

const BASE = "https://www.techinterviewhandbook.org";

async function loadQuestions(): Promise<GrindQuestion[]> {
  const html = await fetchPage(`${BASE}/grind75/`);
  const chunks = [...html.matchAll(/src="(\/grind75\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((m) => m[1]);
  for (const path of chunks) {
    const js = await fetchPage(BASE + path);
    const m = js.match(/JSON\.parse\('(\[\{"slug":(?:[^'\\]|\\.)*)'\)/);
    if (m) {
      console.log(`question data in ${path}`);
      return JSON.parse(unescapeJs(m[1])) as GrindQuestion[];
    }
  }
  throw new Error("Grind question data not found in any chunk");
}

// Constants copied from the site's scheduler.
const MINUTES_FACTOR = 1.96;
const DIFFICULTY_ORDER = { Easy: 0, Medium: 1, Hard: 2 } as const;
const TOPIC_ORDER: Record<string, number> = {
  array: 0, string: 1, matrix: 2, "binary-search": 3, graph: 4, "binary-search-tree": 5, "binary-tree": 6,
  "hash-table": 10, recursion: 11, "linked-list": 12, stack: 13, queue: 14, heap: 15, trie: 16,
  "dynamic-programming": 20, binary: 21, math: 22,
};
const topicName = (t: string) => t.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const byDifficulty = (qs: GrindQuestion[]) =>
  [...qs].sort((a, b) => DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty]);

function grind75Schedule(all: GrindQuestion[], weeks = 8, hoursPerWeek = 8): [string, GrindQuestion[]][] {
  let budget = 60 * hoursPerWeek * weeks;
  const picked: GrindQuestion[] = [];
  for (const q of [...all].sort((a, b) => a.priority - b.priority)) {
    if ((budget -= MINUTES_FACTOR * q.duration) < 0) break;
    picked.push(q);
  }
  const out: [string, GrindQuestion[]][] = [["Week 1", []]];
  let week = 1;
  let used = 0;
  for (const q of byDifficulty(picked)) {
    const mins = MINUTES_FACTOR * q.duration;
    if (week < weeks && used + mins > 60 * hoursPerWeek) {
      week++;
      used = 0;
      out.push([`Week ${week}`, []]);
    }
    out[out.length - 1][1].push(q);
    used += mins;
  }
  return out;
}

function byTopic(all: GrindQuestion[]): [string, GrindQuestion[]][] {
  const topics = [...new Set(all.map((q) => q.topic))].sort((a, b) => (TOPIC_ORDER[a] ?? 99) - (TOPIC_ORDER[b] ?? 99));
  const sorted = byDifficulty(all);
  return topics.map((t) => [topicName(t), sorted.filter((q) => q.topic === t)]);
}

async function toSections(groups: [string, GrindQuestion[]][], report: Report, id: string): Promise<Sheet["sections"]> {
  const sections: Sheet["sections"] = [];
  for (const [name, qs] of groups) {
    const problems: SheetProblem[] = [];
    for (const q of qs) {
      const p = await leetcodeProblem(q.slug, report, `${id} / ${name} / ${q.title}`);
      if (p) problems.push(p);
    }
    sections.push({ name, problems });
  }
  return sections;
}

const questions = await loadQuestions();
console.log(`${questions.length} Grind questions`);
const report = new Report();

const grind75: SheetMeta = {
  id: "grind-75",
  title: "Grind 75",
  description: "The author of the Blind 75 revisits it as a week-by-week plan: 75 questions over 8 weeks at 8 hours a week.",
  author: "Yangshun Tay (Tech Interview Handbook)",
  sourceUrl: `${BASE}/grind75/`,
  category: "Interview prep",
};
console.log(`\n${grind75.title}`);
writeSheet(makeSheet(grind75, await toSections(grind75Schedule(questions), report, grind75.id), report), 75);

const grind169: SheetMeta = {
  id: "grind-169",
  title: "Grind 169",
  description: "Every question in the Grind pool, the full set behind Grind 75, grouped by topic from easiest to hardest.",
  author: "Yangshun Tay (Tech Interview Handbook)",
  sourceUrl: `${BASE}/grind75/?mode=all&grouping=topics`,
  category: "Interview prep",
};
console.log(`\n${grind169.title}`);
writeSheet(makeSheet(grind169, await toSections(byTopic(questions), report, grind169.id), report), 169);

flushLeetcodeCache();
report.print();
