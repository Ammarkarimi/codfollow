import { parseQuestionUrl } from "./questions";
import { initialSrs, type SrsState } from "./srs";
import type { PlatformId } from "./types";

export type QStatus = "todo" | "solved" | "revisit";

export interface TrackedQuestion {
  id: string;
  url: string;
  platform: PlatformId | "other";
  title: string;
  difficulty?: string;
  tags: string[];
  status: QStatus;
  notes: string;
  addedAt: string;
  solvedAt?: string;
  srs?: SrsState;
}

export interface SheetProblem {
  title: string;
  url: string;
  difficulty?: string;
  platform: string;
  tags?: string[];
}

export interface Sheet {
  id: string;
  title: string;
  description: string;
  /** Who curated the list, e.g. "Striver (takeuforward)". */
  author?: string;
  /** Link to the original sheet, shown as attribution. */
  sourceUrl?: string;
  /** Grouping on the sheets page, e.g. "Popular DSA sheets", "Competitive programming". */
  category?: string;
  sections: { name: string; problems: SheetProblem[] }[];
}

export function newQuestion(
  url: string,
  meta: { title?: string; difficulty?: string; tags?: string[] } = {},
  status: QStatus = "todo",
): TrackedQuestion | null {
  const p = parseQuestionUrl(url);
  if (!p) return null;
  const now = new Date();
  return {
    id: p.key,
    url: p.url,
    platform: p.platform,
    title: meta.title || p.guessTitle,
    difficulty: meta.difficulty,
    tags: meta.tags ?? [],
    status,
    notes: "",
    addedAt: now.toISOString(),
    solvedAt: status === "solved" ? now.toISOString() : undefined,
    srs: status === "solved" ? initialSrs(now) : undefined,
  };
}

/** Accepts CSV/TSV with a header containing url (and optionally title, difficulty, section/topic). */
export function parseSheetCsv(text: string, title: string): Sheet {
  const rows = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => splitCsvLine(l, l.includes("\t") ? "\t" : ","));
  const header = rows[0]?.map((h) => h.toLowerCase()) ?? [];
  const hasHeader = header.some((h) => ["url", "link", "problem", "title"].includes(h));
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const urlCol = hasHeader ? col(["url", "link", "problem link", "problem"]) : -1;
  const titleCol = hasHeader ? col(["title", "name", "problem name"]) : -1;
  const diffCol = hasHeader ? col(["difficulty", "level"]) : -1;
  const secCol = hasHeader ? col(["section", "topic", "category", "pattern"]) : -1;

  const sections = new Map<string, Sheet["sections"][number]["problems"]>();
  for (const row of hasHeader ? rows.slice(1) : rows) {
    const url = (urlCol >= 0 ? row[urlCol] : row.find((c) => /^https?:\/\//.test(c))) ?? "";
    const parsed = parseQuestionUrl(url);
    if (!parsed) continue;
    const section = (secCol >= 0 && row[secCol]) || "Problems";
    const list = sections.get(section) ?? [];
    list.push({
      title: (titleCol >= 0 && row[titleCol]) || parsed.guessTitle,
      url: parsed.url,
      difficulty: diffCol >= 0 ? row[diffCol] || undefined : undefined,
      platform: parsed.platform,
    });
    sections.set(section, list);
  }
  return {
    id: `custom-${Date.now().toString(36)}`,
    title: title || "Imported sheet",
    description: "Imported from CSV",
    sections: [...sections.entries()].map(([name, problems]) => ({ name, problems })),
  };
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}
