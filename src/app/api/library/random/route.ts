import { NextResponse, type NextRequest } from "next/server";
import { filterLibrary, loadLibrary, parseLibraryQuery, sample } from "@/lib/library";
import { fetchCfSolved } from "@/lib/platforms/codeforces";
import { sanitizeHandle } from "@/lib/platforms/meta";

export const maxDuration = 60;

/**
 * A shuffled handful of problems matching the library filters. With `cf=<handle>` on the Codeforces
 * source, problems that handle has solved are left out here; the client also skips anything
 * solved in its revision tracker, then shows the first one left.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = parseLibraryQuery(sp);
  const n = Math.min(50, Math.max(1, Number(sp.get("n")) || 20));
  const handle = sanitizeHandle(sp.get("cf"));
  try {
    let pool = filterLibrary((await loadLibrary(q.source)).items, q);
    if (handle && q.source === "codeforces") {
      const solved = await fetchCfSolved(handle).then((r) => new Set(r.solved.keys())).catch(() => null);
      if (solved) pool = pool.filter((p) => !solved.has(p.id));
    }
    return NextResponse.json({ items: sample(pool, n), pool: pool.length }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
