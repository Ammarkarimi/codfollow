import type { Metadata } from "next";
import { GroupView } from "@/components/groups/GroupView";
import { sheetSummaries } from "@/data/sheets";
import { GROUP_TABS, type GroupTab } from "@/lib/groups/types";

// Group data is members-only and fetched client-side with the device key; keep it out of search results.
export const metadata: Metadata = { title: "Group", robots: { index: false } };

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const initialTab: GroupTab = (GROUP_TABS as readonly string[]).includes(String(tab)) ? (tab as GroupTab) : "overview";
  return <GroupView key={id} id={id} sheets={sheetSummaries()} initialTab={initialTab} />;
}
