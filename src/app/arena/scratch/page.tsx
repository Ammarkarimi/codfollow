import type { Metadata } from "next";
import { Scratchpad } from "@/components/arena/Scratchpad";
import { safeExternalUrl } from "@/lib/arena/catalog";

export const metadata: Metadata = { title: "Scratchpad · Arena" };

/** /arena/scratch?u=<problem url>&t=<title>: a free editor for any external problem (no judging). */
export default async function ScratchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const url = safeExternalUrl(one(sp.u));
  const title = one(sp.t).slice(0, 200);
  return <Scratchpad key={url ?? "scratch"} url={url} title={title} />;
}
