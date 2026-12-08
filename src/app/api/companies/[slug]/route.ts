import { NextResponse, type NextRequest } from "next/server";
import { getCompany, getCompanyProblems } from "@/lib/companies";

export const maxDuration = 30;

/** Every public GeeksforGeeks problem tagged with one company (all pages, cached 24 h). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const found = await getCompany(slug.toLowerCase());
    if (!found) return NextResponse.json({ error: "Unknown company" }, { status: 404 });
    const problems = await getCompanyProblems(found.company);
    return NextResponse.json(
      { company: found.company, problems },
      { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" } },
    );
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
