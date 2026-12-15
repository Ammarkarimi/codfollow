"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleDashed, ExternalLink, Pin, Swords, Trash2 } from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import { Card } from "@/components/ui";
import { useSheetProgress } from "@/hooks/useSheetProgress";
import { api, timeAgo } from "@/lib/groups/client";
import type { Challenge, GroupDetail, SourceStatus } from "@/lib/groups/types";
import { LIMITS } from "@/lib/groups/validate";
import { ErrorNote, SourcesNote, Spinner, useApiGet } from "./shared";

/** Any member pins a problem as the group challenge; everyone sees who has solved it so far. */
export function ChallengesTab({ detail }: { detail: GroupDetail }) {
  const groupId = detail.group.id;
  const { data, error, loading, reload } = useApiGet<{ challenges: Challenge[]; sources: SourceStatus[] }>(`/api/groups/${groupId}/challenges`);
  // Ticking a challenge works like a one-problem sheet: it records sheet_tick activity that syncs.
  const { done, toggle, hydrated } = useSheetProgress(`group-${groupId}`);
  const now = useNow();
  const list = data?.challenges ?? [];
  const open = list.filter((c) => !c.endsAt || Date.parse(c.endsAt) > now);
  const past = list.filter((c) => c.endsAt && Date.parse(c.endsAt) <= now);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
        {error && !data ? (
          <ErrorNote error={error.message} onRetry={reload} />
        ) : !data ? (
          <div className="card p-6">
            <Spinner label="Loading challenges" />
          </div>
        ) : !list.length ? (
          <div className="card p-8 text-center text-sm text-ink-2">No challenge pinned yet. Pick a problem everyone should try this week and pin it here.</div>
        ) : (
          <>
            <SourcesNote sources={data.sources} members={detail.members} loading={loading} onRefresh={reload} />
            {open.map((c) => (
              <ChallengeCard now={now} key={c.id} c={c} detail={detail} ticked={hydrated && c.ref in done ? !!done[c.ref] : undefined} onTick={() => toggle({ url: c.ref, title: c.title }, true)} onRemoved={reload} />
            ))}
            {past.length > 0 && (
              <>
                <h2 className="mt-2 text-sm font-semibold text-ink-2">Ended</h2>
                {past.map((c) => (
                  <ChallengeCard now={now} key={c.id} c={c} detail={detail} ticked={hydrated && c.ref in done ? !!done[c.ref] : undefined} onTick={() => toggle({ url: c.ref, title: c.title }, true)} onRemoved={reload} />
                ))}
              </>
            )}
          </>
        )}
      </div>
      <PinForm groupId={groupId} onPinned={reload} />
    </div>
  );
}

function ChallengeCard({ c, detail, now, ticked, onTick, onRemoved }: { c: Challenge; detail: GroupDetail; now: number; ticked?: boolean; onTick: () => void; onRemoved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const me = detail.me;
  const setter = detail.members.find((m) => m.id === c.setBy);
  const mine = c.solvers.find((s) => s.userId === me);
  const meExternal = !!mine?.sources.some((s) => s !== "codfollow");
  // This device's tick wins over the server copy (it may not have synced yet).
  const meTicked = ticked ?? !!mine?.sources.includes("codfollow");
  const solverIds = new Set(c.solvers.filter((s) => s.userId !== me).map((s) => s.userId));
  if (meTicked || meExternal) solverIds.add(me);
  const memberIds = new Set(detail.members.map((m) => m.id));
  const solvedCount = [...solverIds].filter((id) => memberIds.has(id)).length;
  const canRemove = c.setBy === me || detail.group.ownerId === me;
  const ended = !!c.endsAt && Date.parse(c.endsAt) <= now;
  const internal = c.url.startsWith("/");

  const remove = async () => {
    if (!confirm(`Unpin "${c.title}"?`)) return;
    setBusy(true);
    try {
      await api(`/api/groups/${c.groupId}/challenges/${c.id}`, { method: "DELETE" });
      onRemoved();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <section className="card p-5">
      <div className="flex items-start gap-2">
        <Swords size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
        <div className="min-w-0">
          <a href={c.url} {...(internal ? {} : { target: "_blank", rel: "noreferrer" })} className="font-medium hover:underline">
            {c.title}
          </a>
          <div className="mt-0.5 text-xs text-ink-3">
            Pinned by {c.setBy === me ? "you" : (setter?.name ?? "a former member")} · {timeAgo(c.createdAt)}
            {c.endsAt && (ended ? ` · ended ${timeAgo(c.endsAt)}` : ` · ends ${new Date(c.endsAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`)}
          </div>
        </div>
        {canRemove && (
          <button className="ml-auto shrink-0 text-ink-3 hover:text-ink" aria-label={`Unpin ${c.title}`} onClick={remove} disabled={busy}>
            <Trash2 size={14} />
          </button>
        )}
      </div>

      <div className="mt-4 flex items-baseline text-sm">
        <span className="text-ink-2">Solved so far</span>
        <span className="ml-auto font-semibold tabular">{solvedCount}</span>
        <span className="text-xs text-ink-3 tabular">&nbsp;/ {detail.members.length}</span>
      </div>
      <div className="mt-1.5">
        <Meter value={solvedCount} max={Math.max(1, detail.members.length)} label={`${c.title}: members solved`} />
      </div>

      <ul className="mt-3 flex flex-wrap gap-1.5">
        {detail.members.map((m) => {
          const solved = solverIds.has(m.id);
          return (
            <li key={m.id} className={`chip ${solved ? "!text-ink" : ""}`}>
              {solved ? <Check size={12} className="text-accent" aria-hidden /> : <CircleDashed size={12} aria-hidden />}
              {m.id === me ? "You" : m.name}
              <span className="sr-only">{solved ? ": solved" : ": not yet"}</span>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <a href={c.url} {...(internal ? {} : { target: "_blank", rel: "noreferrer" })} className="btn btn-primary">
          Solve {!internal && <ExternalLink size={13} aria-hidden />}
        </a>
        <label className="inline-flex items-center gap-1.5 text-sm text-ink-2">
          <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={meTicked} onChange={onTick} /> I solved it
        </label>
        {meExternal && !meTicked && <span className="text-xs text-ink-3">(detected on your public profile)</span>}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-ink-2">
          {error}
        </p>
      )}
    </section>
  );
}

function PinForm({ groupId, onPinned }: { groupId: string; onPinned: () => void }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Latest URL for the async title lookup: a pasted URL may change before the response arrives.
  const urlRef = useRef(url);
  useEffect(() => {
    urlRef.current = url;
  }, [url]);

  // Fill the title from the problem URL (same resolver as the revision tracker).
  const resolve = async () => {
    const asked = url.trim();
    if (!asked || title.trim()) return;
    try {
      const res = await fetch(`/api/question?url=${encodeURIComponent(asked)}`);
      if (res.ok) {
        const q = (await res.json()) as { title?: string };
        // Ignore late answers: the URL changed or the form was already submitted and cleared.
        if (q.title && urlRef.current.trim() === asked) setTitle((t) => t || q.title!.slice(0, LIMITS.challengeTitle));
      }
    } catch {
      /* type the title instead */
    }
  };

  return (
    <Card title={<span className="inline-flex items-center gap-2"><Pin size={15} aria-hidden /> Pin a challenge</span>} className="self-start">
      <form
        className="flex flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            // End of the chosen local day.
            const endsAt = endsOn ? new Date(`${endsOn}T23:59:59`).toISOString() : null;
            await api(`/api/groups/${groupId}/challenges`, { method: "POST", body: { url: url.trim(), title: title.trim(), endsAt } });
            setUrl("");
            setTitle("");
            setEndsOn("");
            onPinned();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input className="input" placeholder="Problem URL" value={url} onChange={(e) => setUrl(e.target.value)} onBlur={resolve} aria-label="Problem URL" inputMode="url" />
        <input className="input" placeholder="Title" value={title} maxLength={LIMITS.challengeTitle} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
        <label className="text-xs text-ink-2">
          Ends on (optional)
          <input type="date" className="input mt-1" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
        </label>
        <button className="btn btn-primary self-start" disabled={busy || !url.trim() || !title.trim()}>
          {busy ? "Pinning…" : "Pin for the group"}
        </button>
        <p className="text-xs text-ink-3">Up to {LIMITS.activeChallenges} open challenges. Solves on Codeforces and LeetCode are picked up automatically; anything else, tick &quot;I solved it&quot;.</p>
        {error && (
          <p role="alert" className="text-xs text-ink-2">
            {error}
          </p>
        )}
      </form>
    </Card>
  );
}

/** Current time, refreshed every minute, so challenge deadlines flip to "ended" while the page is open. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
