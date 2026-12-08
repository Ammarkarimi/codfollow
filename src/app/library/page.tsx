import type { Metadata } from "next";
import { LibraryBrowser } from "@/components/library/LibraryBrowser";
import { loadLibrary, parseLibraryQuery, queryLibrary, type LibraryData } from "@/lib/library";

export const metadata: Metadata = {
  title: "Problem library",
  description: "Search every public LeetCode, Codeforces and AtCoder problem in one place, by topic, difficulty or rating.",
};

export const maxDuration = 60;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function LibraryPage({ searchParams }: Props) {
  const query = parseLibraryQuery(await searchParams);
  // Render the first page on the server when the catalog is warm; otherwise the client shows a
  // loading state and its request joins the load already in flight (http.cached de-duplicates).
  const data = await Promise.race<LibraryData | null>([
    loadLibrary(query.source).catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
  ]);
  return <LibraryBrowser initialQuery={query} initial={data ? queryLibrary(data, query) : null} />;
}
