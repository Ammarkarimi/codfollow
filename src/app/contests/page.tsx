import type { Metadata } from "next";
import { ContestBoard } from "@/components/ContestBoard";
import { getUpcomingContests } from "@/lib/contests";

export const metadata: Metadata = { title: "Contest calendar" };
export const revalidate = 1800;

export default async function ContestsPage() {
  const feed = await getUpcomingContests();
  return <ContestBoard initial={feed} />;
}
