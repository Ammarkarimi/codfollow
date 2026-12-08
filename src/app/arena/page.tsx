import type { Metadata } from "next";
import { ArenaHome } from "@/components/arena/ArenaHome";

export const metadata: Metadata = {
  title: "Practice arena",
  description: "Original coding problems with hidden tests. Write JavaScript or Python and judge it right in your browser.",
};

export default async function ArenaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  return <ArenaHome initialTag={one(sp.tag)} initialDifficulty={one(sp.difficulty)} />;
}
