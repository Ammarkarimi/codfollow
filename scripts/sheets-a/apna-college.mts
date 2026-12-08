// Apna College "DSA Sheet by Shradha Didi & Aman Bhaiya" (375 questions + bonus tab).
// Run: npx tsx scripts/sheets-a/apna-college.mts
//
// Source: the public Google Sheet, exported as .xlsx so cell hyperlinks survive. Difficulty is
// encoded as the fill colour of the topic cell; the sheet's legend (Easy / Medium / Hard) gives
// the colour → level mapping. Rows resolve to LeetCode, else a GFG practice problem (an article's
// own "practice" link counts), else other judges. Rows that only point at an article are skipped.
import { assemble, fetchRaw, readXlsx, Report, resolveAll, tidyTitle, writeSheet, type RawEntry, type XlsxSheet } from "./lib.mts";

const SHEET_ID = "1hXserPuxVoWMG9Hs7y8wVdRCJTcj3xMBAEYUOXQ5Xag";
const report = new Report("apna-college-375");

const file = await fetchRaw(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`, { gapMs: 1000 });
if (file.status !== 200) throw new Error(`Google Sheets export failed: ${file.status}`);
const tabs = readXlsx(file.body);

/** Legend rows: a cell reading Easy / Medium / Hard whose fill colour marks that level. */
function legend(tab: XlsxSheet): Map<string, string> {
  const out = new Map<string, string>();
  for (const [, cell] of tab.cells) if (/^(easy|medium|hard)$/i.test(cell.value.trim()) && cell.fill) out.set(cell.fill, cell.value.trim()[0].toUpperCase() + cell.value.trim().slice(1).toLowerCase());
  return out;
}

function rowsOf(tab: XlsxSheet, sectionFor: (topic: string) => string): RawEntry[] {
  const levels = legend(tab);
  let header = 0;
  for (let r = 1; r <= tab.maxRow && !header; r++) if (/^topics?$/i.test(tab.cells.get(`A${r}`)?.value.trim() ?? "")) header = r;
  if (!header) throw new Error(`no header row in "${tab.name}"`);
  const out: RawEntry[] = [];
  for (let r = header + 1; r <= tab.maxRow; r++) {
    const a = tab.cells.get(`A${r}`);
    const b = tab.cells.get(`B${r}`);
    const topic = a?.value.trim();
    if (!topic || !b?.value.trim()) continue;
    out.push({
      title: tidyTitle(b.value),
      links: b.link ? [b.link] : [],
      difficulty: a?.fill ? levels.get(a.fill) : undefined,
      section: sectionFor(topic),
    });
  }
  return out;
}

const main = tabs.find((t) => /2\.5 months/i.test(t.name)) ?? tabs[0];
const bonus = tabs.find((t) => /bonus/i.test(t.name));
const entries = [...rowsOf(main, (t) => t), ...(bonus ? rowsOf(bonus, () => "Bonus questions") : [])];

const { resolved, skipped } = await resolveAll(entries, report);
const out = assemble(
  {
    id: "apna-college-375",
    title: "Apna College DSA Sheet (375)",
    description: "Apna College's 375-question placement sheet, topic by topic, plus its bonus tab; entries that only link to an article are left out.",
    author: "Shradha Khapra & Aman Dhattarwal (Apna College)",
    sourceUrl: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/htmlview`,
  },
  resolved,
  report,
);
writeSheet(out, report, { rows: entries.length, skipped: skipped.length });
