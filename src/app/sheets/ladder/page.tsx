"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, RefreshCw } from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import { PageHeader } from "@/components/ui";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { useSheetProgress } from "@/hooks/useSheetProgress";
import type { ProfileConfig } from "@/lib/share";

interface LadderResponse {
  rating: number;
  bands: number[];
  solvedCount: number;
  problems: { key: string; name: string; url: string; rating: number; tags: string[]; solvedCount: number }[];
  error?: string;
}

export default function LadderPage() {
  const [profile, , hydrated] = useLocalStorage<ProfileConfig>(STORAGE.profile, { handles: {} });
  const [rating, setRating] = useState("");
  const [data, setData] = useState<LadderResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { done, toggle } = useSheetProgress("cf-ladder");
  const handle = profile.handles.codeforces;

  const load = async (r?: string) => {
    setLoading(true);
    setError(null);
    const q = new URLSearchParams();
    if (handle) q.set("cf", handle);
    if (r) q.set("rating", r);
    try {
      const res = await fetch(`/api/ladder?${q}`);
      const json = (await res.json()) as LadderResponse;
      if (!res.ok) throw new Error(json.error ?? "Failed to build ladder");
      setData(json);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hydrated) load();
  }, [hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  const solved = data?.problems.filter((p) => done[p.url]).length ?? 0;

  return (
    <div className="max-w-4xl">
      <Link href="/sheets" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">
        <ArrowLeft size={12} aria-hidden /> All sheets
      </Link>
      <PageHeader
        title="Personal Codeforces ladder"
        sub={
          handle ? (
            <>Built for <strong>@{handle}</strong> from your accepted submissions.</>
          ) : (
            <>No Codeforces handle connected, so this ladder is generic. <Link className="text-accent underline underline-offset-2" href="/connect">Connect one</Link> to skip problems you&apos;ve solved.</>
          )
        }
      >
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            load(rating);
          }}
        >
          <input className="input !w-36" inputMode="numeric" placeholder="Target rating" value={rating} onChange={(e) => setRating(e.target.value.replace(/\D/g, ""))} aria-label="Override rating" />
          <button className="btn" disabled={loading}>
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden /> Rebuild
          </button>
        </form>
      </PageHeader>

      {error && <div className="card mb-4 p-4 text-sm text-[var(--critical-ink)]">{error}</div>}
      {!data && !error && <div className="py-16 text-center text-sm text-ink-2">Building your ladder from the Codeforces problemset…</div>}
      {data && (
        <div className={loading ? "opacity-60" : ""}>
          <div className="card mb-4 p-4">
            <div className="mb-2 flex items-baseline text-sm">
              <span>
                Rating {data.rating} · bands {data.bands[0]}–{data.bands[data.bands.length - 1]}
                {handle ? ` · ${data.solvedCount} already solved and skipped` : ""}
              </span>
              <span className="ml-auto font-semibold tabular">{solved}</span>
              <span className="text-xs text-ink-3 tabular">&nbsp;/ {data.problems.length}</span>
            </div>
            <Meter value={solved} max={data.problems.length} label="Ladder progress" />
          </div>
          {data.problems.length === 0 && (
            <div className="card p-8 text-center text-sm text-ink-2">No unsolved problems left in these rating bands. Try a different target rating.</div>
          )}
          {data.bands.map((band) => {
            const list = data.problems.filter((p) => p.rating === band);
            if (!list.length) return null;
            return (
              <section key={band} className="card mb-4">
                <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Rated {band}</h2>
                <ul className="divide-y divide-[var(--border)]">
                  {list.map((p) => (
                    <li key={p.key} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--accent)]"
                        checked={!!done[p.url]}
                        onChange={() => toggle({ url: p.url, title: `${p.key}. ${p.name}`, tags: p.tags }, true)}
                        aria-label={`Mark ${p.name} solved`}
                      />
                      <a href={p.url} target="_blank" rel="noreferrer" className={`hover:underline ${done[p.url] ? "text-ink-3 line-through" : ""}`}>
                        {p.key}. {p.name}
                      </a>
                      <ExternalLink size={12} className="text-ink-3" aria-hidden />
                      <span className="ml-auto flex flex-wrap gap-1">
                        {p.tags.slice(0, 3).map((t) => (
                          <span key={t} className="chip !py-0">{t}</span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
