"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CircleCheck, Loader2, RefreshCw } from "lucide-react";
import { PlatformDot } from "@/components/PlatformDot";
import { api, ClientApiError } from "@/lib/groups/client";
import type { GroupMember, SourceStatus } from "@/lib/groups/types";
import { PLATFORMS } from "@/lib/platforms/meta";

export function Initials({ name, size = 26, highlight = false }: { name: string; size?: number; highlight?: boolean }) {
  const letters =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-full font-semibold ${highlight ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-2"}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {letters}
    </span>
  );
}

export function HandleDots({ handles }: { handles: GroupMember["handles"] }) {
  const ids = PLATFORMS.filter((p) => handles[p.id]);
  if (!ids.length) return null;
  return (
    <span className="inline-flex gap-1" title={ids.map((p) => `${p.name}: ${handles[p.id]}`).join(" · ")}>
      {ids.map((p) => (
        <PlatformDot key={p.id} id={p.id} size={6} />
      ))}
    </span>
  );
}

export function ErrorNote({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card flex items-center gap-2 p-4 text-sm text-ink-2">
      <AlertCircle size={16} className="shrink-0 text-[var(--critical-ink)]" aria-hidden />
      <span>
        <span className="sr-only">Error: </span>
        {error}
      </span>
      {onRetry && (
        <button className="btn ml-auto shrink-0" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden /> Retry
        </button>
      )}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-3" role="status">
      <Loader2 size={14} className="animate-spin" aria-hidden /> {label}
    </span>
  );
}

/** GET with the identity's token. `path` null = don't fetch yet. Keeps old data visible while reloading. */
export function useApiGet<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    if (!path) return;
    const n = ++seq.current;
    setLoading(true);
    try {
      const d = await api<T>(path);
      if (n === seq.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (n === seq.current) setError({ status: e instanceof ClientApiError ? e.status : 0, message: (e as Error).message });
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    setData(null);
    setError(null);
    void reload();
  }, [reload]);
  return { data, error, loading, reload, setData };
}

/** Explains where ✓ marks come from, and which public profiles are still loading or failed. */
export function SourcesNote({ sources, members, loading, onRefresh }: { sources: SourceStatus[]; members: GroupMember[]; loading: boolean; onRefresh: () => void }) {
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "A member";
  const ok = sources.filter((s) => s.state === "ok");
  const pending = sources.filter((s) => s.state === "pending");
  const failed = sources.filter((s) => s.state === "error");
  const cf = ok.filter((s) => s.source === "codeforces").length;
  const lc = ok.filter((s) => s.source === "leetcode").length;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
      <span className="inline-flex items-center gap-1.5">
        <CircleCheck size={13} aria-hidden /> Ticks in CodFollow
        {cf > 0 && <>, plus {cf} public Codeforces profile{cf > 1 ? "s" : ""}</>}
        {lc > 0 && <>{cf > 0 ? " and" : ", plus"} {lc} LeetCode profile{lc > 1 ? "s" : ""} (recent accepted)</>}
      </span>
      {pending.length > 0 && <Spinner label={`${pending.length} profile${pending.length > 1 ? "s" : ""} still loading`} />}
      {failed.length > 0 && (
        <span className="inline-flex items-center gap-1" title={failed.map((s) => `${nameOf(s.userId)} · ${s.source}: ${s.error}`).join("\n")}>
          <AlertCircle size={13} className="text-[var(--critical-ink)]" aria-hidden />
          Couldn&apos;t read {failed.map((s) => `${nameOf(s.userId)}'s ${s.source === "codeforces" ? "Codeforces" : "LeetCode"}`).join(", ")}
        </span>
      )}
      <button className="ml-auto inline-flex items-center gap-1 text-ink-2 hover:text-ink" onClick={onRefresh} disabled={loading}>
        <RefreshCw size={12} className={loading ? "animate-spin" : ""} aria-hidden /> Refresh
      </button>
    </div>
  );
}

export const firstName = (name: string) => name.split(/\s+/)[0] || name;
