"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarCheck2, Code2, NotebookPen, Search, Timer } from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import { PageHeader } from "@/components/ui";
import { ARENA_PROBLEMS, ARENA_TAGS, arenaProblemOfTheDay } from "@/lib/arena/catalog";
import type { ArenaDifficulty } from "@/lib/arena/types";
import { DifficultyTag, StatusIcon, useArenaProgress } from "./bits";

const DIFFS: ArenaDifficulty[] = ["Easy", "Medium", "Hard"];
type StatusFilter = "" | "solved" | "attempted" | "todo";

export function ArenaHome({ initialTag = "", initialDifficulty = "" }: { initialTag?: string; initialDifficulty?: string }) {
  const progress = useArenaProgress();
  const [q, setQ] = useState("");
  const [diff, setDiff] = useState(DIFFS.includes(initialDifficulty as ArenaDifficulty) ? initialDifficulty : "");
  const [tag, setTag] = useState(ARENA_TAGS.includes(initialTag) ? initialTag : "");
  const [status, setStatus] = useState<StatusFilter>("");
  const potd = useMemo(() => arenaProblemOfTheDay(new Date()), []);

  const statusOf = (slug: string) => progress.problems[slug]?.status;
  const solvedBy = (d?: ArenaDifficulty) => ARENA_PROBLEMS.filter((p) => (!d || p.difficulty === d) && statusOf(p.slug) === "solved").length;
  const totalBy = (d?: ArenaDifficulty) => ARENA_PROBLEMS.filter((p) => !d || p.difficulty === d).length;
  const attempted = ARENA_PROBLEMS.filter((p) => statusOf(p.slug) === "attempted").length;

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return ARENA_PROBLEMS.map((p, i) => ({ ...p, n: i + 1 })).filter((p) => {
      const st = progress.problems[p.slug]?.status;
      if (diff && p.difficulty !== diff) return false;
      if (tag && !p.tags.includes(tag)) return false;
      if (status === "solved" && st !== "solved") return false;
      if (status === "attempted" && st !== "attempted") return false;
      if (status === "todo" && st) return false;
      return !s || p.title.toLowerCase().includes(s) || p.tags.some((t) => t.toLowerCase().includes(s));
    });
  }, [q, diff, tag, status, progress]);

  const filtered = q || diff || tag || status;

  return (
    <div>
      <PageHeader
        title="Practice arena"
        sub={`${ARENA_PROBLEMS.length} original problems with hidden tests. JavaScript and Python run right in your browser; nothing is uploaded.`}
      >
        <Link href="/arena/mock" className="btn">
          <Timer size={15} aria-hidden /> Mock interview
        </Link>
        <Link href="/arena/scratch" className="btn">
          <NotebookPen size={15} aria-hidden /> Scratchpad
        </Link>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="card col-span-2 p-4 md:col-span-1">
            <div className="text-xs text-ink-2">Solved</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular">
              {solvedBy()}
              <span className="text-sm font-normal text-ink-3"> / {totalBy()}</span>
            </div>
            <div className="mt-2">
              <Meter value={solvedBy()} max={totalBy()} label="Arena problems solved" />
            </div>
            <div className="mt-1.5 text-xs text-ink-3 tabular">{attempted} attempted</div>
          </div>
          {DIFFS.map((d) => (
            <button
              key={d}
              className={`card p-4 text-left transition-colors hover:bg-surface-2 ${diff === d ? "ring-2 ring-[var(--accent)]" : ""}`}
              onClick={() => setDiff((cur) => (cur === d ? "" : d))}
              aria-pressed={diff === d}
              title={`Show ${d} problems`}
            >
              <DifficultyTag d={d} />
              <div className="mt-1 text-2xl font-semibold tracking-tight tabular">
                {solvedBy(d)}
                <span className="text-sm font-normal text-ink-3"> / {totalBy(d)}</span>
              </div>
              <div className="mt-2">
                <Meter value={solvedBy(d)} max={totalBy(d)} label={`${d} solved`} />
              </div>
            </button>
          ))}
        </div>

        {potd && (
          <div className="card flex flex-col p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
              <CalendarCheck2 size={14} className="text-accent" aria-hidden /> Problem of the day
              <span className="ml-auto">
                <StatusIcon status={statusOf(potd.slug)} size={15} />
              </span>
            </div>
            <Link href={`/arena/${potd.slug}`} className="mt-2 text-base font-semibold hover:underline">
              {potd.title}
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <DifficultyTag d={potd.difficulty} className="mr-1" />
              {potd.tags.map((t) => (
                <span key={t} className="chip !py-0">
                  {t}
                </span>
              ))}
            </div>
            <div className="mt-auto pt-3">
              <Link href={`/arena/${potd.slug}`} className="btn btn-primary">
                <Code2 size={15} aria-hidden /> {statusOf(potd.slug) === "solved" ? "Solve again" : "Solve now"}
              </Link>
              <span className="ml-3 text-xs text-ink-3">Changes at 00:00 UTC</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <label className="relative min-w-48 flex-1">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" aria-hidden />
          <input className="input !pl-8" placeholder="Search titles and topics" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search problems" />
        </label>
        <select className="input !w-auto" value={diff} onChange={(e) => setDiff(e.target.value)} aria-label="Difficulty">
          <option value="">Any difficulty</option>
          {DIFFS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select className="input !w-auto" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Topic">
          <option value="">Any topic</option>
          {ARENA_TAGS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} aria-label="Status">
          <option value="">Any status</option>
          <option value="todo">Not started</option>
          <option value="attempted">Attempted</option>
          <option value="solved">Solved</option>
        </select>
      </div>

      <div className="mt-2 mb-2 flex items-center text-xs text-ink-2 tabular">
        Showing {list.length} of {ARENA_PROBLEMS.length}
        {filtered && (
          <button
            className="ml-2 text-accent underline underline-offset-2"
            onClick={() => {
              setQ("");
              setDiff("");
              setTag("");
              setStatus("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        {list.length ? (
          <ul className="divide-y divide-[var(--border)]">
            {list.map((p) => (
              <li key={p.slug}>
                <Link href={`/arena/${p.slug}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-surface-2">
                  <StatusIcon status={progress.problems[p.slug]?.status} />
                  <span className="w-6 shrink-0 text-xs text-ink-3 tabular">{p.n}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{p.title}</span>
                  <span className="hidden shrink-0 gap-1 md:flex">
                    {p.tags.map((t) => (
                      <span key={t} className="chip !py-0">
                        {t}
                      </span>
                    ))}
                  </span>
                  <DifficultyTag d={p.difficulty} className="w-16 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-10 text-center text-sm text-ink-2">No problems match these filters.</p>
        )}
      </div>
    </div>
  );
}
