import { NextResponse, type NextRequest } from "next/server";
import { fetchCfSolved } from "@/lib/platforms/codeforces";
import { sanitizeHandle } from "@/lib/platforms/meta";

export const maxDuration = 30;

/** /api/library/solved?cf=<handle> → canonical URLs of every Codeforces problem the handle has accepted. */
export async function GET(req: NextRequest) {
  const handle = sanitizeHandle(req.nextUrl.searchParams.get("cf"));
  if (!handle) return NextResponse.json({ error: "Pass a Codeforces handle as ?cf=" }, { status: 400 });
  try {
    const { solved } = await fetchCfSolved(handle);
    const urls = [...solved.values()]
      .filter((p) => p.contestId)
      .map((p) => `https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`);
    return NextResponse.json({ handle, urls }, { headers: { "Cache-Control": "public, s-maxage=600" } });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg.includes("not found") ? 404 : 502 });
  }
}
