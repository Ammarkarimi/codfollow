import type { Metadata } from "next";
import { Friends } from "@/components/Friends";

export const metadata: Metadata = { title: "Friends leaderboard" };

export default function ComparePage() {
  return <Friends />;
}
