"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Code2, ExternalLink, Lock, Plus, Shuffle, X } from "lucide-react";
import { PlatformDot } from "@/components/PlatformDot";
import { PageHeader, fmt } from "@/components/ui";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { recordActivity } from "@/lib/activity";
import {
  LC_DIFFICULTIES,
  libraryQueryString,
  type LibraryProblem,
  type LibraryQuery,
  type LibraryResult,
  type LibrarySort,
  type LibrarySource,
} from "@/lib/library";
import { parseQuestionUrl } from "@/lib/questions";
import type { ProfileConfig } from "@/lib/share";
import { canonicalTopic } from "@/lib/topics";
import { newQuestion, type TrackedQuestion } from "@/lib/tracker";

const SOURCES: { id: LibrarySource; name: string }[] = [
  { id: "leetcode", name: "LeetCode" },
  { id: "codeforces", name: "Codeforces" },
  { id: "atcoder", name: "AtCoder" },
];

const LABELS: Record<LibrarySource, { level: string; tags: string; allTags: string; count: string; sorts: [LibrarySort, string][] }> = {
  leetcode: {
    level: "Difficulty",
    tags: "Topics",
    allTags: "All topics",
    count: "Acceptance",
    sorts: [["default", "Problem number"], ["easy", "Easiest first"], ["hard", "Hardest first"], ["popular", "Highest acceptance"], ["title", "Title A–Z"]],
  },
  codeforces: {
    level: "Rating",
    tags: "Tags",
    allTags: "All tags",
    count: "Solved by",
    sorts: [["default", "Newest first"], ["easy", "Rating: low to high"], ["hard", "Rating: high to low"], ["popular", "Most solved"], ["title", "Title A–Z"]],
  },
  atcoder: {
    level: "Difficulty",
    tags: "Series",
    allTags: "All contest series",
    count: "Solved by",
    sorts: [["default", "Newest first"], ["easy", "Difficulty: low to high"], ["hard", "Difficulty: high to low"], ["popular", "Most solved"], ["title", "Title A–Z"]],
  },
};

const trackerTitle = (p: LibraryProblem) => `${p.code}. ${p.title}`;
const editorHref = (p: LibraryProblem) => `/arena/scratch?u=${encodeURIComponent(p.url)}&t=${encodeURIComponent(trackerTitle(p))}`;

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 2) return "just now";
  if (mins < 90) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 36 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

type CfSolved = { handle: string; urls?: Set<string>; error?: string };

export function LibraryBrowser({ initialQuery, initial }: { initialQuery: LibraryQuery; initial: LibraryResult | null }) {
  const [query, setQuery] = useState<LibraryQuery>(initialQuery);
  const [result, setResult] = useState<LibraryResult | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initial);
  const [retry, setRetry] = useState(0);
  const [text, setText] = useState(initialQuery.q);
  const [range, setRange] = useState({ min: initialQuery.min?.toString() ?? "", max: initialQuery.max?.toString() ?? "" });
  const [pick, setPick] = useState<{ p?: LibraryProblem; msg?: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [cfSolved, setCfSolved] = useState<CfSolved | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const [tracker, setTracker] = useLocalStorage<TrackedQuestion[]>(STORAGE.tracker, []);
  const [profile] = useLocalStorage<ProfileConfig>(STORAGE.profile, { handles: {} });
  const cf = profile.handles?.codeforces;
  const trackerById = useMemo(() => new Map(tracker.map((t) => [t.id, t])), [tracker]);

  const qs = libraryQueryString(query);
  const loadedKey = useRef<string | null>(initial ? qs : null);
  const L = LABELS[query.source];

  // Fetch the page whenever the query changes; keep the URL shareable.
  useEffect(() => {
    window.history.replaceState(null, "", qs ? `/library?${qs}` : "/library");
    if (loadedKey.current === qs) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    fetch(`/api/library?${qs}`, { signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Couldn't load the library");
        return j as LibraryResult;
      })
      .then((j) => {
        loadedKey.current = qs;
        setResult(j);
        setLoading(false);
      })
      .catch((e: Error) => {
        if (ctrl.signal.aborted) return;
        setError(e.message);
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [qs, retry]);

  // Debounced inputs feed the query.
  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.q === text.trim() ? q : { ...q, q: text.trim(), page: 1 })), 300);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    const t = setTimeout(() => {
      const toNum = (s: string) => (s.trim() && Number.isFinite(Number(s)) ? Math.round(Number(s)) : undefined);
      const min = toNum(range.min);
      const max = toNum(range.max);
      setQuery((q) => (q.min === min && q.max === max ? q : { ...q, min, max, page: 1 }));
    }, 400);
    return () => clearTimeout(t);
  }, [range]);

  // Codeforces solved checks come from the connected handle.
  useEffect(() => {
    if (!cf || query.source !== "codeforces" || cfSolved?.handle === cf) return;
    fetch(`/api/library/solved?cf=${encodeURIComponent(cf)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Couldn't load your Codeforces submissions");
        setCfSolved({ handle: cf, urls: new Set(j.urls as string[]) });
      })
      .catch((e: Error) => setCfSolved({ handle: cf, error: e.message }));
  }, [cf, query.source, cfSolved?.handle]);

  const update = (patch: Partial<LibraryQuery>) => setQuery((q) => ({ ...q, ...patch, page: patch.page ?? 1 }));

  const switchSource = (source: LibrarySource) => {
    if (source === query.source) return;
    setRange({ min: "", max: "" });
    setPick(null);
    setQuery((q) => ({ ...q, source, tag: "", difficulty: "", min: undefined, max: undefined, sort: "default", free: false, page: 1 }));
  };

  const clearFilters = () => {
    setText("");
    setRange({ min: "", max: "" });
    setQuery((q) => ({ ...q, q: "", tag: "", difficulty: "", min: undefined, max: undefined, free: false, page: 1 }));
  };

  const statusOf = (p: LibraryProblem) => {
    const key = parseQuestionUrl(p.url)?.key;
    const t = key ? trackerById.get(key) : undefined;
    return { inTracker: !!t, solved: !!cfSolved?.urls?.has(p.url) || t?.status === "solved" };
  };

  const addToTracker = (p: LibraryProblem) => {
    const q = newQuestion(p.url, {
      title: trackerTitle(p),
      difficulty: p.difficulty ?? (p.rating !== undefined ? String(p.rating) : undefined),
      tags: p.source === "atcoder" ? [] : [...new Set(p.tags.map(canonicalTopic))],
    });
    if (!q || trackerById.has(q.id)) return;
    setTracker((list) => (list.some((x) => x.id === q.id) ? list : [q, ...list]));
    recordActivity({ kind: "tracker_add", ref: q.url, title: q.title, meta: { source: p.source } });
  };

  const randomUnsolved = async () => {
    setPicking(true);
    try {
      const sp = new URLSearchParams(libraryQueryString({ ...query, page: 1 }));
      sp.set("n", "30");
      if (query.source === "leetcode") sp.set("free", "1"); // a Premium pick isn't much use
      if (query.source === "codeforces" && cf) sp.set("cf", cf);
      const r = await fetch(`/api/library/random?${sp}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Couldn't pick a problem");
      const p = (j.items as LibraryProblem[]).find((x) => !statusOf(x).solved);
      setPick(p ? { p } : { msg: j.pool ? "Everything drawn is already solved. Try again or widen the filters." : "No problems match these filters." });
    } catch (e) {
      setPick({ msg: (e as Error).message });
    } finally {
      setPicking(false);
    }
  };

  const goToPage = (page: number) => {
    update({ page });
    const top = topRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) topRef.current?.scrollIntoView({ block: "start" });
  };

  const filtered = !!(query.q || query.tag || query.difficulty || query.min !== undefined || query.max !== undefined || query.free);
  const tagOptions = result && result.source === query.source ? result.tags : [];
  const showTagOption = query.tag && !tagOptions.some((t) => t.name === query.tag);
  const sourceName = SOURCES.find((s) => s.id === query.source)!.name;

  // Plain render helpers (not components): defining components inside render remounts them every time.
  const rowActions = (p: LibraryProblem) => {
    const { inTracker } = statusOf(p);
    return (
      <div className="flex justify-end gap-1">
        <button
          className="btn !px-2 !py-1"
          onClick={() => addToTracker(p)}
          disabled={inTracker}
          title={inTracker ? "Already in your revision tracker" : "Add to revision tracker"}
          aria-label={inTracker ? `${p.title} is in your tracker` : `Add ${p.title} to your tracker`}
        >
          {inTracker ? <Check size={13} aria-hidden /> : <Plus size={13} aria-hidden />}
        </button>
        <Link className="btn !px-2 !py-1" href={editorHref(p)} title="Open in editor" aria-label={`Open ${p.title} in the editor`}>
          <Code2 size={13} aria-hidden />
        </Link>
      </div>
    );
  };

  const level = (p: LibraryProblem) =>
    p.difficulty ? <span className="chip !py-0">{p.difficulty}</span> : p.rating !== undefined ? <span className="tabular">{p.rating}</span> : <span className="text-ink-3">–</span>;

  return (
    <div>
      <PageHeader
        title="Problem library"
        sub="Every public problem on LeetCode, Codeforces and AtCoder in one searchable catalog. Titles, ratings and tags only: problems open on their own site."
      >
        <button className="btn" onClick={randomUnsolved} disabled={picking || !result} title="A random problem you haven't solved, matching the current filters">
          <Shuffle size={14} aria-hidden /> {picking ? "Picking…" : "Random unsolved"}
        </button>
      </PageHeader>

      <div className="mb-3 flex gap-1.5" role="tablist" aria-label="Source">
        {SOURCES.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={query.source === s.id}
            className={`chip !py-1 ${query.source === s.id ? "!border-accent !bg-accent-soft !text-ink" : ""}`}
            onClick={() => switchSource(s.id)}
          >
            <PlatformDot id={s.id} /> {s.name}
          </button>
        ))}
      </div>

      {/* Filters: one row, scoping the table below */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input className="input !w-56" type="search" placeholder="Search title or number" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search problems" />
        <select className="input !w-auto max-w-56" value={query.tag} onChange={(e) => update({ tag: e.target.value })} aria-label={L.tags}>
          <option value="">{L.allTags}</option>
          {showTagOption && <option value={query.tag}>{query.tag}</option>}
          {tagOptions.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name} ({fmt(t.count)})
            </option>
          ))}
        </select>
        {query.source === "leetcode" ? (
          <select className="input !w-auto" value={query.difficulty} onChange={(e) => update({ difficulty: e.target.value })} aria-label="Difficulty">
            <option value="">Any difficulty</option>
            {LC_DIFFICULTIES.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        ) : (
          <span className="flex items-center gap-1">
            <input className="input !w-20" inputMode="numeric" placeholder="Min" value={range.min} onChange={(e) => setRange((r) => ({ ...r, min: e.target.value.replace(/[^\d-]/g, "") }))} aria-label={`Minimum ${L.level.toLowerCase()}`} />
            <span className="text-ink-3">–</span>
            <input className="input !w-20" inputMode="numeric" placeholder="Max" value={range.max} onChange={(e) => setRange((r) => ({ ...r, max: e.target.value.replace(/[^\d-]/g, "") }))} aria-label={`Maximum ${L.level.toLowerCase()}`} />
          </span>
        )}
        {query.source === "leetcode" && (
          <label className="flex items-center gap-1.5 text-xs text-ink-2">
            <input type="checkbox" checked={query.free} onChange={(e) => update({ free: e.target.checked })} /> Hide Premium
          </label>
        )}
        {filtered && (
          <button className="text-xs text-accent underline underline-offset-2" onClick={clearFilters}>
            Clear filters
          </button>
        )}
        <select className="input !w-auto sm:ml-auto" value={query.sort} onChange={(e) => update({ sort: e.target.value as LibrarySort })} aria-label="Sort">
          {L.sorts.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {pick && (
        <div className="card mb-3 flex flex-wrap items-center gap-3 p-3.5 text-sm">
          <Shuffle size={15} className="text-accent" aria-hidden />
          {pick.p ? (
            <>
              <span className="text-ink-2">Random pick</span>
              <a href={pick.p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium hover:underline">
                {trackerTitle(pick.p)}
                <ExternalLink size={11} className="text-ink-3" aria-hidden />
              </a>
              {level(pick.p)}
              {rowActions(pick.p)}
              <button className="btn !py-1 text-xs" onClick={randomUnsolved} disabled={picking}>
                Another
              </button>
            </>
          ) : (
            <span className="text-ink-2">{pick.msg}</span>
          )}
          <button className="ml-auto text-ink-3 hover:text-ink" aria-label="Dismiss" onClick={() => setPick(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      <div ref={topRef} className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
        {result && result.source === query.source && (
          <span className="tabular">
            {fmt(result.total)} {result.total === 1 ? "problem" : "problems"}
            {filtered ? ` of ${fmt(result.sourceTotal)}` : ""} · catalog refreshed {ago(result.fetchedAt)}
            {result.stale ? ` (${sourceName} didn't answer the last refresh)` : ""}
          </span>
        )}
        {query.source === "codeforces" &&
          (cf ? (
            <span className="sm:ml-auto">
              {cfSolved?.handle === cf && cfSolved.urls
                ? `Solved checks from @${cf} (${fmt(cfSolved.urls.size)} accepted) and your tracker`
                : cfSolved?.handle === cf && cfSolved.error
                  ? `Couldn't load @${cf}'s submissions: ${cfSolved.error}`
                  : `Loading @${cf}'s submissions…`}
            </span>
          ) : (
            <span className="sm:ml-auto">
              <Link href="/connect" className="text-accent underline underline-offset-2">Connect your Codeforces handle</Link> to see what you&apos;ve solved.
            </span>
          ))}
      </div>

      {error && (
        <div className="card mb-3 flex flex-wrap items-center gap-3 p-4 text-sm">
          <span className="text-[var(--critical-ink)]">{error}</span>
          <button className="btn ml-auto" onClick={() => setRetry((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}

      {!result || result.source !== query.source ? (
        !error && (
          <div className="card p-10 text-center text-sm text-ink-2">
            Loading the {sourceName} catalog… The first load after a restart fetches every problem, so it can take a few seconds.
          </div>
        )
      ) : (
        <>
          <div className="card relative overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="whitespace-nowrap border-b border-line text-left text-xs text-ink-2">
                  <th className="w-10 px-4 py-2.5 font-medium">
                    <span className="sr-only">Solved</span>
                  </th>
                  <th className="px-2 py-2.5 font-medium">#</th>
                  <th className="px-2 py-2.5 font-medium">Title</th>
                  <th className="px-2 py-2.5 font-medium">{L.level}</th>
                  <th className="px-2 py-2.5 font-medium">{L.tags}</th>
                  <th className="px-2 py-2.5 text-right font-medium">{L.count}</th>
                  <th className="px-4 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className={loading ? "opacity-60" : ""}>
                {result.items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-ink-2">
                      No problems match these filters.{" "}
                      <button className="text-accent underline underline-offset-2" onClick={clearFilters}>
                        Clear filters
                      </button>
                    </td>
                  </tr>
                )}
                {result.items.map((p) => {
                  const { solved } = statusOf(p);
                  // Keep the active tag visible when a row has more tags than fit.
                  const tags = query.tag && p.tags.includes(query.tag) ? [query.tag, ...p.tags.filter((t) => t !== query.tag)] : p.tags;
                  return (
                    <tr key={p.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-2">
                        {solved && <CheckCircle2 size={15} className="text-[var(--good-ink)]" aria-label="Solved" />}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-ink-2 tabular">{p.code}</td>
                      <td className="px-2 py-2">
                        <a href={p.url} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1.5 font-medium hover:underline ${solved ? "text-ink-2" : ""}`}>
                          {p.title}
                          {p.paidOnly && <Lock size={12} className="text-ink-3" aria-label="LeetCode Premium" />}
                          <ExternalLink size={11} className="shrink-0 text-ink-3" aria-hidden />
                        </a>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {level(p)}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {tags.slice(0, 3).map((t) => (
                            <button key={t} className={`chip !py-0 ${query.tag === t ? "!border-accent !text-ink" : ""}`} onClick={() => update({ tag: t })}>
                              {t}
                            </button>
                          ))}
                          {tags.length > 3 && (
                            <span className="text-xs text-ink-3" title={tags.slice(3).join(", ")}>
                              +{tags.length - 3}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right text-ink-2 tabular">
                        {p.acRate !== undefined ? `${p.acRate.toFixed(1)}%` : p.solvedCount !== undefined ? fmt(p.solvedCount) : "–"}
                      </td>
                      <td className="px-4 py-2">
                        {rowActions(p)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {result.total > 0 && (
            <div className="mt-3 flex items-center gap-2 text-xs text-ink-2">
              <span className="tabular">
                {fmt((result.page - 1) * result.pageSize + 1)}–{fmt(Math.min(result.total, result.page * result.pageSize))} of {fmt(result.total)}
              </span>
              <div className="ml-auto flex items-center gap-2">
                <button className="btn !px-2 !py-1" disabled={result.page <= 1 || loading} onClick={() => goToPage(result.page - 1)} aria-label="Previous page">
                  <ChevronLeft size={14} />
                </button>
                <span className="tabular">
                  Page {fmt(result.page)} of {fmt(result.pages)}
                </span>
                <button className="btn !px-2 !py-1" disabled={result.page >= result.pages || loading} onClick={() => goToPage(result.page + 1)} aria-label="Next page">
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
          {query.source === "atcoder" && (
            <p className="mt-3 text-xs text-ink-3">
              AtCoder difficulty is the estimate from AtCoder Problems (kenkoooo.com). AtCoder has no topic tags, so problems are grouped by contest series.
            </p>
          )}
        </>
      )}
    </div>
  );
}
