import type { Metadata } from "next";
import { SheetsBrowser } from "@/components/sheets/SheetsBrowser";
import { PageHeader, fmt } from "@/components/ui";
import { sheetSummaries } from "@/data/sheets";

export const metadata: Metadata = {
  title: "DSA sheets & practice ladders",
  description:
    "Striver A2Z, Love Babbar 450, Apna College, NeetCode, Blind 75, Grind, CP-31, A2OJ ladders and more: every popular DSA sheet with free progress tracking.",
};

export default function SheetsPage() {
  // Summaries only: the full sheets are large and stay on the server.
  const summaries = sheetSummaries();
  const problems = summaries.reduce((n, s) => n + s.total, 0);
  return (
    <div>
      <PageHeader
        title="Sheets & practice ladders"
        sub={`${summaries.length} curated sheets with ${fmt(problems)} problems, a ladder built from your own Codeforces history, and any sheet you import. Every sheet is free.`}
      />
      <SheetsBrowser summaries={summaries} />
    </div>
  );
}
