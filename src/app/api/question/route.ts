import { NextResponse, type NextRequest } from "next/server";
import { cached } from "@/lib/http";
import { fetchLeetcodeQuestion } from "@/lib/platforms/leetcode";
import { parseQuestionUrl } from "@/lib/questions";
import { upstreamLimit } from "@/lib/rate-limit";
import { canonicalTopic } from "@/lib/topics";

/** Resolve a pasted problem URL into title / difficulty / tags for the tracker. */
export async function GET(req: NextRequest) {
  const parsed = parseQuestionUrl(req.nextUrl.searchParams.get("url") ?? "");
  if (!parsed) return NextResponse.json({ error: "Not a problem URL" }, { status: 400 });
  let meta: { title: string; difficulty?: string; tags: string[] } = { title: parsed.guessTitle, tags: [] };
  if (parsed.platform === "leetcode") {
    const limited = upstreamLimit(req, "question");
    if (limited) return limited;
    const q = await cached(`lcq:${parsed.slug}`, 24 * 3600_000, () => fetchLeetcodeQuestion(parsed.slug)).catch(() => null);
    if (q) meta = { title: `${q.id}. ${q.title}`, difficulty: q.difficulty, tags: q.tags.map(canonicalTopic) };
  }
  return NextResponse.json({ ...parsed, ...meta }, { headers: { "Cache-Control": "public, s-maxage=86400" } });
}
