import coreSheet from "@/data/core-sheet.json";
import type { Sheet } from "@/lib/tracker";
import { SHEETS_A } from "./registry-a";
import { SHEETS_B } from "./registry-b";

const core: Sheet = { ...(coreSheet as Sheet), author: "CodFollow", category: "CodFollow" };

/** Every built-in sheet. Server-side only: import summaries into client components, not this list. */
export const ALL_SHEETS: Sheet[] = [core, ...SHEETS_A, ...SHEETS_B];

export function getSheet(id: string): Sheet | undefined {
  return ALL_SHEETS.find((s) => s.id === id);
}

export interface SheetSummary {
  id: string;
  title: string;
  description: string;
  author?: string;
  sourceUrl?: string;
  category?: string;
  total: number;
  sections: number;
}

export function sheetSummaries(): SheetSummary[] {
  return ALL_SHEETS.map((s) => ({
    id: s.id,
    title: s.title,
    description: s.description,
    author: s.author,
    sourceUrl: s.sourceUrl,
    category: s.category,
    total: s.sections.reduce((n, x) => n + x.problems.length, 0),
    sections: s.sections.length,
  }));
}
