import { NextResponse, type NextRequest } from "next/server";
import { loadLibrary, parseLibraryQuery, queryLibrary } from "@/lib/library";

export const maxDuration = 60;

/**
 * /api/library?source=leetcode|codeforces|atcoder&q=&tag=&difficulty=&min=&max=&sort=&free=1&page=
 * 50 problems per page plus tag facets. Catalogs are built server-side and kept for 24 h.
 */
export async function GET(req: NextRequest) {
  const q = parseLibraryQuery(req.nextUrl.searchParams);
  try {
    const result = queryLibrary(await loadLibrary(q.source), q);
    return NextResponse.json(result, {
      headers: { "Cache-Control": result.stale ? "public, s-maxage=300" : "public, s-maxage=21600, stale-while-revalidate=86400" },
    });
  } catch (e) {
    return NextResponse.json({ error: `Couldn't load the ${q.source} catalog: ${(e as Error).message}` }, { status: 502 });
  }
}
