"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, ExternalLink, Search, SkipForward } from "lucide-react";
import { useSheetProgress } from "@/hooks/useSheetProgress";
import type { Sheet, SheetProblem } from "@/lib/tracker";
import { Meter } from "./charts/Bars";
import { platformLabel, SheetPlatformDot } from "./sheets/platform";
import { fmt, PageHeader } from "./ui";

/** Long sheets (Striver A2Z, Love Babbar 450, …) open folded at the section you are working on. */
const FOLD_ABOVE = 150;
const LEVEL_ORDER = ["Easy", "Medium", "Hard"];

function difficultyOptions(sheet: Sheet): string[] {
  const set = new Set<string>();
  for (const s of sheet.sections) for (const p of s.problems) if (p.difficulty) set.add(p.difficulty);
  const rank = (d: string) => {
    const i = LEVEL_ORDER.indexOf(d);
    if (i >= 0) return i;
    const n = Number(d);
    return Number.isFinite(n) ? 10 + n : 1e6;
  };
  return [...set].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** "Step 3: Arrays · FAQs (Medium)" → group "Step 3: Arrays", name "FAQs (Medium)". */
function splitSection(name: string): { group?: string; label: string } {
  const i = name.indexOf(" · ");
  return i > 0 ? { group: name.slice(0, i), label: name.slice(i + 3) } : { label: name };
}

const rowId = (s: number, i: number) => `sheet-row-${s}-${i}`;

export function SheetView({ sheet }: { sheet: Sheet }) {
  const { done, toggle, hydrated } = useSheetProgress(sheet.id);
  const [sync, setSync] = useState(true);
  const [hideDone, setHideDone] = useState(false);
  const [difficulty, setDifficulty] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<number, boolean> | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const total = sheet.sections.reduce((s, x) => s + x.problems.length, 0);
  const solvedMap = hydrated ? done : {};
  const solved = sheet.sections.reduce((s, x) => s + x.problems.filter((p) => solvedMap[p.url]).length, 0);
  const levels = useMemo(() => difficultyOptions(sheet), [sheet]);
  const platforms = useMemo(() => {
    const m = new Map<string, { label: string; platform: string; url: string; n: number }>();
    for (const s of sheet.sections)
      for (const p of s.problems) {
        const label = platformLabel(p.platform, p.url);
        const cur = m.get(label) ?? { label, platform: p.platform, url: p.url, n: 0 };
        cur.n++;
        m.set(label, cur);
      }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [sheet]);

  const q = query.trim().toLowerCase();
  const matches = (p: SheetProblem, section: string) =>
    (!hideDone || !solvedMap[p.url]) &&
    (!difficulty || p.difficulty === difficulty) &&
    (!q || p.title.toLowerCase().includes(q) || section.toLowerCase().includes(q) || p.tags?.some((t) => t.toLowerCase().includes(q)));

  const visible = sheet.sections.map((sec) => sec.problems.map((p, i) => ({ p, i })).filter(({ p }) => matches(p, sec.name)));
  const shown = visible.reduce((n, l) => n + l.length, 0);

  // Long sheets open folded, with only the section holding your next unsolved problem expanded.
  // Decided once, when progress first loads (during render, not in an effect): later ticks must not re-fold the page.
  const [foldDecided, setFoldDecided] = useState(false);
  if (hydrated && !foldDecided) {
    setFoldDecided(true);
    if (total > FOLD_ABOVE && open === null) {
      const first = sheet.sections.findIndex((sec) => sec.problems.some((p) => !done[p.url]));
      setOpen({ [Math.max(0, first)]: true });
    }
  }
  const isOpen = (s: number) => (q ? true : open ? !!open[s] : total <= FOLD_ABOVE || s === 0);
  const setAll = (value: boolean) => setOpen(Object.fromEntries(sheet.sections.map((_, s) => [s, value])));
  const toggleSection = (s: number) => setOpen((o) => ({ ...(o ?? Object.fromEntries(sheet.sections.map((_, k) => [k, isOpen(k)]))), [s]: !isOpen(s) }));

  const jumpToNext = () => {
    for (let s = 0; s < visible.length; s++) {
      const hit = visible[s].find(({ p }) => !solvedMap[p.url]);
      if (!hit) continue;
      setOpen((o) => ({ ...(o ?? Object.fromEntries(sheet.sections.map((_, k) => [k, isOpen(k)]))), [s]: true }));
      setFlash(rowId(s, hit.i));
      return;
    }
    setFlash("none");
  };

  // Scroll after the section has rendered open.
  useEffect(() => {
    if (!flash) return;
    if (flash !== "none") {
      const el = document.getElementById(flash);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.querySelector("input")?.focus({ preventScroll: true });
    }
    const t = setTimeout(() => setFlash(null), flash === "none" ? 4000 : 1800);
    return () => clearTimeout(t);
  }, [flash]);

  const allOpen = sheet.sections.every((_, s) => isOpen(s));
  // A group heading ("Step 1: Basics") is shown above the first visible section of each group.
  const groupHeaders: (string | undefined)[] = [];
  for (let s = 0, last: string | undefined; s < sheet.sections.length; s++) {
    if (!visible[s].length) {
      groupHeaders.push(undefined);
      continue;
    }
    const { group } = splitSection(sheet.sections[s].name);
    groupHeaders.push(group && group !== last ? group : undefined);
    last = group;
  }

  return (
    <div className="max-w-4xl">
      <Link href="/sheets" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">
        <ArrowLeft size={12} aria-hidden /> All sheets
      </Link>
      <PageHeader title={sheet.title} sub={sheet.description} />
      {(sheet.author || sheet.sourceUrl) && (
        <p className="-mt-3 mb-5 text-xs text-ink-2">
          {sheet.author && <>Curated by {sheet.author}</>}
          {sheet.author && sheet.sourceUrl && " · "}
          {sheet.sourceUrl && (
            <a href={sheet.sourceUrl} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
              original sheet ↗
            </a>
          )}
        </p>
      )}

      <div className="card mb-4 p-4">
        <div className="mb-2 flex items-baseline text-sm">
          <span>Progress</span>
          <span className="ml-auto font-semibold tabular">{fmt(solved)}</span>
          <span className="text-xs text-ink-3 tabular">&nbsp;/ {fmt(total)}</span>
        </div>
        <Meter value={solved} max={total} label="Sheet progress" />
        {platforms.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
            {platforms.map((p) => (
              <span key={p.label} className="inline-flex items-center gap-1.5">
                <SheetPlatformDot platform={p.platform} url={p.url} />
                {p.label} <span className="tabular text-ink-3">{fmt(p.n)}</span>
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="relative min-w-48 flex-1">
            <span className="sr-only">Search problems</span>
            <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className="input !pl-8" type="search" placeholder="Search problems, topics or tags" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {levels.length > 0 && (
            <select className="input !w-auto !py-1.5" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">
              <option value="">Any difficulty</option>
              {levels.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          )}
          <button className="btn" onClick={jumpToNext} disabled={!hydrated}>
            <SkipForward size={14} aria-hidden /> Next unsolved
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-2">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} /> Add ticked problems to my revision queue
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Hide solved
          </label>
          {sheet.sections.length > 1 && !q && (
            <button className="ml-auto text-accent underline underline-offset-2" onClick={() => setAll(!allOpen)}>
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          )}
        </div>
        <p className="sr-only" aria-live="polite">
          {flash === "none" ? "Every problem in view is solved." : q || difficulty || hideDone ? `${shown} problems shown` : ""}
        </p>
        {flash === "none" && <p className="mt-2 text-xs text-ink-2">Every problem in view is solved.</p>}
      </div>

      {shown === 0 && (q || difficulty || hideDone) && <p className="card p-6 text-center text-sm text-ink-2">No problems match these filters.</p>}

      <div className="space-y-3">
        {sheet.sections.map((sec, s) => {
          const list = visible[s];
          if (!list.length) return null;
          const { label } = splitSection(sec.name);
          const groupHeader = groupHeaders[s];
          const secDone = sec.problems.filter((p) => solvedMap[p.url]).length;
          const expanded = isOpen(s);
          const bodyId = `sheet-section-${s}`;
          return (
            <Fragment key={sec.name}>
              {groupHeader && <h2 className="px-1 pt-3 text-sm font-semibold">{groupHeader}</h2>}
              <section className="card">
                <button
                  className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  aria-expanded={expanded}
                  aria-controls={bodyId}
                  onClick={() => toggleSection(s)}
                  disabled={!!q}
                >
                  {expanded ? <ChevronDown size={14} aria-hidden className="text-ink-3" /> : <ChevronRight size={14} aria-hidden className="text-ink-3" />}
                  <h3 className="text-sm font-semibold">{label}</h3>
                  <span className="ml-auto text-xs text-ink-2 tabular">
                    {secDone}/{sec.problems.length}
                  </span>
                  <span className="w-24">
                    <Meter value={secDone} max={sec.problems.length} label={`${sec.name} progress`} />
                  </span>
                </button>
                {expanded && (
                  <ul id={bodyId} className="divide-y divide-[var(--border)] border-t border-line">
                    {list.map(({ p, i }) => {
                      const id = rowId(s, i);
                      const isDone = !!solvedMap[p.url];
                      return (
                        <li key={p.url} id={id} className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${flash === id ? "bg-accent-soft" : ""}`}>
                          <input
                            type="checkbox"
                            className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                            checked={isDone}
                            onChange={() => toggle(p, sync)}
                            aria-label={`Mark ${p.title} solved`}
                          />
                          <SheetPlatformDot platform={p.platform} url={p.url} />
                          <a href={p.url} target="_blank" rel="noreferrer" className={`min-w-0 hover:underline ${isDone ? "text-ink-3 line-through" : ""}`}>
                            {p.title}
                            <span className="sr-only"> on {platformLabel(p.platform, p.url)}</span>
                          </a>
                          <ExternalLink size={12} className="shrink-0 text-ink-3" aria-hidden />
                          {p.difficulty && <span className="chip ml-auto shrink-0 !py-0">{p.difficulty}</span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
