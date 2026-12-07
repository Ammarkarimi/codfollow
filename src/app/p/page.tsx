import type { Metadata } from "next";
import Link from "next/link";
import { ProfileView } from "@/components/ProfileView";
import { fetchAll } from "@/lib/platforms";
import { hasAnyHandle, parseProfileParams, profileQuery } from "@/lib/share";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const cfg = parseProfileParams(await searchParams);
  const who = cfg.name ?? Object.values(cfg.handles)[0] ?? "Coder";
  const q = profileQuery(cfg);
  return {
    title: `${who}'s coding profile`,
    description: `Live problem-solving, contest and project stats for ${who}.`,
    openGraph: { images: [{ url: `/api/card?${q}`, width: 520, height: 210 }] },
  };
}

/** Public, server-rendered portfolio. Every view fetches fresh stats (cached ~10 min). */
export default async function PublicProfile({ searchParams }: Props) {
  const cfg = parseProfileParams(await searchParams);
  if (!hasAnyHandle(cfg.handles))
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <h1 className="text-xl font-semibold">No handles in this link</h1>
        <p className="mt-2 text-sm text-ink-2">A profile link looks like <code>/p?name=Ada&amp;cf=ada&amp;lc=ada</code>.</p>
        <Link className="btn btn-primary mt-5" href="/connect">Build your link</Link>
      </div>
    );
  const platforms = await fetchAll(cfg.handles);
  return <ProfileView platforms={platforms} name={cfg.name} actions={<Link href="/connect" className="btn">Make your own</Link>} />;
}
