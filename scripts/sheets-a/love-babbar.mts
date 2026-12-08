// Love Babbar's "DSA Cracker" 450 sheet.
// Run: npx tsx scripts/sheets-a/love-babbar.mts
//
// Sources:
//  - the original spreadsheet Love Babbar shares on Google Drive (topic, problem name, link);
//  - the open-source 450dsa.com tracker (github.com/AsishRaju/450-DSA), which mirrors the same
//    rows in the same order and adds refreshed GFG practice links plus Code360 alternatives.
// Each row resolves to LeetCode, else a GFG practice problem (an article's own "practice" link
// counts), else Code360 / SPOJ / other judges. Rows that only point at an article are skipped.
import { assemble, fetchRaw, fetchText, readXlsx, Report, resolveAll, tidyTitle, writeSheet, type RawEntry } from "./lib.mts";

const DRIVE_ID = "1FMdN_OCfOI0iAeDlqswCiC2DZzD4nPsb";
const MIRROR = "https://raw.githubusercontent.com/AsishRaju/450-DSA/master/src/450DSAFinal.js";

const report = new Report("love-babbar-450");

const xlsx = await fetchRaw(`https://drive.google.com/uc?export=download&id=${DRIVE_ID}`, { gapMs: 1000 });
if (xlsx.status !== 200) throw new Error(`Drive download failed: ${xlsx.status}`);
const [sheet] = readXlsx(xlsx.body);

interface Row {
  topic: string;
  title: string;
  link?: string;
}
const rows: Row[] = [];
for (let r = 1; r <= sheet.maxRow; r++) {
  const topic = sheet.cells.get(`A${r}`)?.value.trim();
  const b = sheet.cells.get(`B${r}`);
  if (!topic || !b?.value.trim() || /^topic:?$/i.test(topic)) continue;
  rows.push({ topic, title: tidyTitle(b.value), link: b.link });
}

// The mirror is a JS module whose question objects are plain JSON: parse them, never eval.
const js = await fetchText(MIRROR, { gapMs: 500 });
const mirror = [...js.matchAll(/\{\s*"Topic"[\s\S]*?\}/g)].map((m) => JSON.parse(m[0]) as { Topic: string; Problem: string; URL?: string; URL2?: string });
if (mirror.length !== rows.length) report.note(`mirror has ${mirror.length} rows, spreadsheet ${rows.length}: matching by title only`);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const byTitle = new Map(mirror.map((m) => [`${norm(m.Topic)}|${norm(m.Problem)}`, m]));

const entries: RawEntry[] = rows.map((row, i) => {
  // Same row order in both; the mirror fixed a few typos, so a matching topic at the same index is enough.
  const sameRow = mirror.length === rows.length && mirror[i] && norm(mirror[i].Topic) === norm(row.topic);
  const m = sameRow ? mirror[i] : byTitle.get(`${norm(row.topic)}|${norm(row.title)}`);
  if (!m) report.note(`no mirror row for "${row.title}"`);
  return {
    title: row.title,
    // Refreshed mirror link first, then the original, then the Code360 alternative.
    links: [m?.URL, row.link, m?.URL2].filter((l): l is string => !!l),
    section: row.topic.replace(/\s+/g, " "),
  };
});

const { resolved, skipped } = await resolveAll(entries, report);
const out = assemble(
  {
    id: "love-babbar-450",
    title: "Love Babbar DSA Cracker (450)",
    description: "Love Babbar's topic-wise list of classic placement problems, from arrays to dynamic programming; repeats and article-only entries are left out.",
    author: "Love Babbar (CodeHelp)",
    sourceUrl: `https://drive.google.com/file/d/${DRIVE_ID}/view`,
  },
  resolved,
  report,
);
writeSheet(out, report, { rows: rows.length, skipped: skipped.length });
