import type { Metadata } from "next";
import { ReviewView } from "@/components/engagement/ReviewView";

export const metadata: Metadata = {
  title: "Year in review",
  description: "Your year of practice: problems solved, XP, active days, longest streak, busiest month, top topics and achievements.",
};

export default function ReviewPage() {
  return <ReviewView />;
}
