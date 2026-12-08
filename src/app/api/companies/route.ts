import { NextResponse } from "next/server";
import { getDirectory } from "@/lib/companies";

/** Company directory: GeeksforGeeks company tags (public lists) merged with LeetCode's company counts. */
export async function GET() {
  try {
    const dir = await getDirectory();
    // A partial directory (one site down) should recover quickly instead of sitting in the CDN for a day.
    const maxAge = dir.failed.length ? 600 : 86400;
    return NextResponse.json(dir, { headers: { "Cache-Control": `public, s-maxage=${maxAge}, stale-while-revalidate=86400` } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
