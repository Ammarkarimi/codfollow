"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Link2, RefreshCw } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { ProfileView } from "@/components/ProfileView";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { DEMO_PROFILE } from "@/lib/demo";
import { hasAnyHandle, profileQuery, type ProfileConfig } from "@/lib/share";
import type { PlatformStats } from "@/lib/types";

export default function DashboardPage() {
  const [profile, setProfile, hydrated] = useLocalStorage<ProfileConfig>(STORAGE.profile, { handles: {} });
  const [data, setData] = useState<PlatformStats[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = profileQuery(profile);

  const load = useCallback(async () => {
    if (!hasAnyHandle(profile.handles)) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/stats?${q}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load");
      setData(json.platforms);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (hydrated) load();
  }, [hydrated, load]);

  if (!hydrated) return null;

  if (!hasAnyHandle(profile.handles))
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-semibold">Your coding profile, in one place</h1>
        <p className="mt-2 text-ink-2">Add your public usernames to see every platform on one live dashboard. It takes about 30 seconds and needs no account.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/connect" className="btn btn-primary">
            <Link2 size={14} aria-hidden /> Connect profiles
          </Link>
          <button className="btn" onClick={() => setProfile(DEMO_PROFILE)}>
            Try the demo
          </button>
        </div>
      </div>
    );

  const share = typeof window !== "undefined" ? `${window.location.origin}/p?${q}` : "";
  const actions = (
    <>
      <button className="btn" onClick={load} disabled={loading}>
        <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden /> Refresh
      </button>
      <CopyButton text={share} label="Copy public link" />
      <a className="btn" href={`/p?${q}`} target="_blank" rel="noreferrer">
        <ExternalLink size={14} aria-hidden /> View public
      </a>
    </>
  );

  if (!data)
    return (
      <div className="py-24 text-center text-sm text-ink-2">
        {error ? (
          <>
            <p className="text-[var(--critical-ink)]">{error}</p>
            <button className="btn mt-3" onClick={load}>Try again</button>
          </>
        ) : (
          <>
            <RefreshCw size={20} className="mx-auto mb-3 animate-spin" aria-hidden />
            Fetching live stats from {Object.keys(profile.handles).length} platforms…
          </>
        )}
      </div>
    );

  return (
    // Refetch keeps the frame: previous numbers stay visible, dimmed, until fresh ones arrive.
    <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
      <ProfileView platforms={data} name={profile.name} actions={actions} />
    </div>
  );
}
