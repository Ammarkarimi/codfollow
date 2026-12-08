import type { Metadata } from "next";
import { MockInterview } from "@/components/arena/MockInterview";

export const metadata: Metadata = { title: "Mock interview · Arena" };

export default function MockPage() {
  return <MockInterview />;
}
