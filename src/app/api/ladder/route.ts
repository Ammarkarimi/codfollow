import { NextResponse, type NextRequest } from "next/server";
import { buildLadder } from "@/lib/ladder";
import { sanitizeHandle } from "@/lib/platforms/meta";
import { upstreamLimit } from "@/lib/rate-limit";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const handle = sanitizeHandle(sp.get("cf")) ?? undefined;
  const r = Number(sp.get("rating"));
  const limited = upstreamLimit(req, "ladder", 20);
  if (limited) return limited;
  try {
    const ladder = await buildLadder({ handle, rating: Number.isFinite(r) && r > 0 ? r : undefined, count: 40 });
    return NextResponse.json(ladder, { headers: { "Cache-Control": "public, s-maxage=900" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
