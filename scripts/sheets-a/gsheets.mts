// Two more widely shared Google-Sheets DSA lists: Arsh Goyal's 45-day sheet and Fraz's
// LeadCoding sheet. Run: npx tsx scripts/sheets-a/gsheets.mts [arsh|fraz …]
//
// Source: each public Google Sheet, exported as .xlsx so cell hyperlinks survive. Both sheets list
// bare problem URLs (no names), so titles come from the platform itself while validating: LeetCode
// GraphQL, GFG's problem endpoint (an article's own "practice" link counts). Video and editorial
// columns are ignored.
import { parseQuestionUrl } from "../../src/lib/questions";
import { assemble, fetchRaw, readXlsx, Report, resolveAll, writeSheet, type RawEntry, type XlsxSheet } from "./lib.mts";

const isUrl = (s: string | undefined): s is string => !!s && /^https?:\/\/\S+$/i.test(s.trim());
const guessTitle = (url: string) => parseQuestionUrl(url)?.guessTitle ?? url;

async function exportXlsx(id: string): Promise<XlsxSheet> {
  const file = await fetchRaw(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, { gapMs: 1000 });
  if (file.status !== 200) throw new Error(`Google Sheets export failed for ${id}: ${file.status}`);
  const [first] = readXlsx(file.body);
  return first;
}

/** The URL a reader sees in the cell, falling back to the cell's hyperlink target. */
function linksOf(tab: XlsxSheet, ref: string): string[] {
  const cell = tab.cells.get(ref);
  if (!cell) return [];
  const shown = cell.value.match(/https?:\/\/\S+/)?.[0];
  return [shown, cell.link].filter((l): l is string => !!l && /^https?:\/\//.test(l));
}

const titleCase = (s: string) => s.trim().toLowerCase().replace(/(^|\s|\/)\p{L}/gu, (c) => c.toUpperCase());

// --- Arsh Goyal: column A = difficulty, column B = problem URL; topic rows have only column B.
async function arsh() {
  const id = "1MGVBJ8HkRbCnU6EQASjJKCqQE8BWng4qgL0n3vCVOxE";
  const report = new Report("arsh-goyal-dsa");
  const tab = await exportXlsx(id);
  const entries: RawEntry[] = [];
  let section = "";
  for (let r = 4; r <= tab.maxRow; r++) {
    const a = tab.cells.get(`A${r}`)?.value.trim() ?? "";
    const b = tab.cells.get(`B${r}`)?.value.trim() ?? "";
    if (!b) continue;
    const links = linksOf(tab, `B${r}`);
    if (!links.length && !a) {
      section = b.replace(/\s+/g, " ").trim();
      if (section === section.toUpperCase()) section = titleCase(section);
      continue;
    }
    if (!links.length) continue;
    const level = /^(easy|medium|hard)/i.exec(a)?.[1];
    entries.push({ title: guessTitle(links[0]), links, difficulty: level && titleCase(level), section: section || "Problems" });
  }
  const { resolved, skipped } = await resolveAll(entries, report);
  const sheet = assemble(
    {
      id: "arsh-goyal-dsa",
      title: "Arsh Goyal DSA Sheet",
      description: "Arsh Goyal's 45-day #CrackYourPlacement plan of interview problems, from arrays to segment trees.",
      author: "Arsh Goyal",
      sourceUrl: `https://docs.google.com/spreadsheets/d/${id}/htmlview`,
    },
    resolved,
    report,
  );
  writeSheet(sheet, report, { rows: entries.length, skipped: skipped.length });
}

// --- Fraz: topic rows in caps, then EASY / MEDIUM / HARD rows, then one problem URL per row.
async function fraz() {
  const id = "1-wKcV99KtO91dXdPkwmXGTdtyxAfk1mbPXQg81R9sFE";
  const report = new Report("fraz-leadcoding");
  const tab = await exportXlsx(id);
  const LEVEL = /^(easy|medium|hard|medium\s*\/\s*hard)\s*$/i;
  const entries: RawEntry[] = [];
  let topic = "";
  let level: string | undefined;
  for (let r = 6; r <= tab.maxRow; r++) {
    const b = tab.cells.get(`B${r}`)?.value.trim() ?? "";
    if (!b) continue;
    const links = linksOf(tab, `B${r}`).filter((l) => !/youtu\.?be|t\.me\//.test(l));
    if (links.length) {
      entries.push({ title: guessTitle(links[0]), links, difficulty: level, section: topic || "Problems" });
      continue;
    }
    if (LEVEL.test(b)) {
      level = /hard/i.test(b) ? "Hard" : /medium/i.test(b) ? "Medium" : "Easy";
      continue;
    }
    // Numbered concept notes ("1- What is recursion") and asides are not problems.
    if (/^\d+\s*-/.test(b) || b.length > 40 || /too easy/i.test(b)) continue;
    topic = titleCase(b.replace(/\s+/g, " "))
      .replace(/\bBfs\b/, "BFS")
      .replace(/\bDfs\b/, "DFS")
      .replace(/\bPrograming\b/, "Programming");
    level = undefined;
  }
  const { resolved, skipped } = await resolveAll(entries, report);
  const sheet = assemble(
    {
      id: "fraz-leadcoding",
      title: "LeadCoding DSA Sheet by Fraz",
      description: "Mohammad Fraz's LeetCode-only sheet, topic by topic and easy to hard, built alongside his Lead Coding videos.",
      author: "Mohammad Fraz (Lead Coding)",
      sourceUrl: `https://docs.google.com/spreadsheets/d/${id}/htmlview`,
    },
    resolved,
    report,
  );
  writeSheet(sheet, report, { rows: entries.length, skipped: skipped.length });
}

const wanted = new Set(process.argv.slice(2));
if (!wanted.size || wanted.has("arsh")) await arsh();
if (!wanted.size || wanted.has("fraz")) await fraz();
