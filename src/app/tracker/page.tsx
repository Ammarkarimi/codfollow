import type { Metadata } from "next";
import { Tracker } from "@/components/Tracker";

export const metadata: Metadata = { title: "Revision tracker" };

export default function TrackerPage() {
  return <Tracker />;
}
