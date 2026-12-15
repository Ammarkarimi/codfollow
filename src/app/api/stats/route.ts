import { NextResponse, type NextRequest } from "next/server";
import { aggregate } from "@/lib/aggregate";
import { fetchAll } from "@/lib/platforms";
import { upstreamLimit } from "@/lib/rate-limit";
import { hasAnyHandle, parseProfileParams } from "@/lib/share";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const cfg = parseProfileParams(req.nextUrl.searchParams);
  if (!hasAnyHandle(cfg.handles)) return NextResponse.json({ error: "Add at least one handle, e.g. ?cf=tourist" }, { status: 400 });
  const limited = upstreamLimit(req, "stats");
  if (limited) return limited;
  const stats = await fetchAll(cfg.handles);
  return NextResponse.json(aggregate(stats), {
    headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
  });
}
