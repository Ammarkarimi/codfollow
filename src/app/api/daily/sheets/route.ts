import { NextResponse, type NextRequest } from "next/server";
import { getSheet } from "@/data/sheets";

/**
 * Compact section map for built-in sheets: GET /api/daily/sheets?ids=core,striver-sde
 * Used client-side for the "Section cleared" achievement and sheet titles on /today and /review,
 * so the full sheet registry never ships in the client bundle.
 */
export interface SheetSections {
  title: string;
  sections: { name: string; refs: string[] }[];
}

export async function GET(req: NextRequest) {
  const ids = (req.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[\w-]{1,80}$/.test(s))
    .slice(0, 50);
  const sheets: Record<string, SheetSections> = {};
  for (const id of ids) {
    const s = getSheet(id);
    if (s) sheets[id] = { title: s.title, sections: s.sections.map((sec) => ({ name: sec.name, refs: sec.problems.map((p) => p.url) })) };
  }
  return NextResponse.json({ sheets }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
