import type { Metadata } from "next";

export const metadata: Metadata = { title: "Codeforces ladder" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
