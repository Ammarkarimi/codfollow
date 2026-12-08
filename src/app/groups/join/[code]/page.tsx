import type { Metadata } from "next";
import { JoinLanding } from "@/components/groups/JoinLanding";

export const metadata: Metadata = { title: "Join a group", robots: { index: false } };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <JoinLanding code={decodeURIComponent(code).slice(0, 64)} />;
}
