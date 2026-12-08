import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArenaWorkspace } from "@/components/arena/ArenaWorkspace";
import { ARENA_PROBLEMS } from "@/lib/arena/catalog";
import { getArenaProblem } from "@/lib/arena/problems";

export const dynamicParams = false;

export function generateStaticParams() {
  return ARENA_PROBLEMS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getArenaProblem(slug);
  return p ? { title: `${p.title} · Arena`, description: `${p.difficulty} practice problem (${p.tags.join(", ")}). Solve it in the browser in JavaScript or Python.` } : {};
}

export default async function ArenaProblemPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const problem = getArenaProblem(slug);
  if (!problem) notFound();
  const i = ARENA_PROBLEMS.findIndex((p) => p.slug === slug);
  const pick = (j: number) => (ARENA_PROBLEMS[j] ? { slug: ARENA_PROBLEMS[j].slug, title: ARENA_PROBLEMS[j].title } : null);
  return <ArenaWorkspace problem={problem} prev={pick(i - 1)} next={pick(i + 1)} />;
}
