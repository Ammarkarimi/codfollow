import { NextResponse } from "next/server";
import { getUpcomingContests } from "@/lib/contests";

export async function GET() {
  const feed = await getUpcomingContests();
  return NextResponse.json(feed, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=21600" } });
}
