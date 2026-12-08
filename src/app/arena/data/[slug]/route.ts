import { ARENA_PROBLEMS } from "@/lib/arena/catalog";
import { getArenaProblem } from "@/lib/arena/problems";

/** One full problem as JSON (statement + tests), for client features such as the mock interview. */
export const dynamicParams = false;

export function generateStaticParams() {
  return ARENA_PROBLEMS.map((p) => ({ slug: p.slug }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getArenaProblem(slug);
  if (!p) return Response.json({ error: "Unknown problem" }, { status: 404 });
  return Response.json(p, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
