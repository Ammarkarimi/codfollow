import type { Metadata } from "next";
import { TodayView } from "@/components/engagement/TodayView";

export const metadata: Metadata = {
  title: "Today",
  description: "Your daily plan: the LeetCode daily, an arena and a Codeforces problem of the day, due reviews, the next contest, your streak, XP and weekly goal.",
};

export default function TodayPage() {
  return <TodayView />;
}
