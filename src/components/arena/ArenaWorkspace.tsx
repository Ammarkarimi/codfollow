"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, History } from "lucide-react";
import { VERDICT_SHORT } from "@/lib/arena/judge";
import { LANGUAGE_BY_ID } from "@/lib/arena/languages";
import { getSubmissions, subscribeArenaProgress, type Submission } from "@/lib/arena/progress";
import type { ArenaProblem } from "@/lib/arena/types";
import { DifficultyTag, ProblemStatement, StatusIcon, useArenaProgress, verdictColor } from "./bits";
import { Solver, type LoadRequest } from "./Solver";

type Neighbour = { slug: string; title: string } | null;

function useSubmissions(slug: string): Submission[] {
  const [subs, setSubs] = useState<Submission[]>([]);
  useEffect(() => {
    const load = () => setSubs(getSubmissions(slug));
    load();
    return subscribeArenaProgress(load);
  }, [slug]);
  return subs;
}

const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export function ArenaWorkspace({ problem, prev, next }: { problem: ArenaProblem; prev: Neighbour; next: Neighbour }) {
  const progress = useArenaProgress();
  const entry = progress.problems[problem.slug];
  const subs = useSubmissions(problem.slug);
  const [pane, setPane] = useState<"problem" | "history">("problem");
  const [loadReq, setLoadReq] = useState<LoadRequest | null>(null);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <Link href="/arena" className="inline-flex items-center gap-1 text-ink-2 hover:text-ink">
          <ArrowLeft size={12} aria-hidden /> All problems
        </Link>
        <div className="ml-auto flex gap-1.5">
          {prev ? (
            <Link href={`/arena/${prev.slug}`} className="btn !px-2 !py-1 !text-xs" title={prev.title}>
              <ChevronLeft size={14} aria-hidden /> Previous
            </Link>
          ) : null}
          {next ? (
            <Link href={`/arena/${next.slug}`} className="btn !px-2 !py-1 !text-xs" title={next.title}>
              Next <ChevronRight size={14} aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className="card flex min-w-0 flex-col lg:max-h-[calc(100vh-7.5rem)]">
          <div className="border-b border-line px-4 pt-4 pb-0 sm:px-5">
            <div className="flex items-start gap-2">
              <h1 className="text-lg font-semibold tracking-tight sm:text-xl">{problem.title}</h1>
              <span className="mt-1.5 ml-auto shrink-0">
                <StatusIcon status={entry?.status} />
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <DifficultyTag d={problem.difficulty} className="mr-1" />
              {problem.tags.map((t) => (
                <Link key={t} href={`/arena?tag=${encodeURIComponent(t)}`} className="chip !py-0 hover:text-ink">
                  {t}
                </Link>
              ))}
            </div>
            <div className="mt-3 flex gap-1 text-xs" role="tablist">
              {(["problem", "history"] as const).map((p) => (
                <button
                  key={p}
                  role="tab"
                  aria-selected={pane === p}
                  onClick={() => setPane(p)}
                  className={`-mb-px border-b-2 px-2.5 py-1.5 ${pane === p ? "border-[var(--accent)] font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink"}`}
                >
                  {p === "problem" ? "Problem" : `Submissions${subs.length ? ` (${subs.length})` : ""}`}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            {pane === "problem" ? (
              <ProblemStatement problem={problem} />
            ) : subs.length ? (
              <ul className="divide-y divide-[var(--border)] text-sm">
                {subs.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="w-28 font-medium" style={{ color: verdictColor(s.verdict) }} title={s.verdict}>
                      {s.verdict === "Accepted" ? "Accepted" : `${VERDICT_SHORT[s.verdict]} on test ${s.failedAt ?? "?"}`}
                    </span>
                    <span className="text-xs text-ink-2">{LANGUAGE_BY_ID[s.language].label}</span>
                    <span className="text-xs text-ink-3 tabular">
                      {s.passed}/{s.total} · {s.timeMs} ms
                    </span>
                    <span className="ml-auto text-xs text-ink-3">{ago(s.at)}</span>
                    <button
                      className="text-xs text-accent underline underline-offset-2"
                      onClick={() => {
                        setLoadReq({ code: s.code, language: s.language, nonce: Date.now() });
                        setPane("problem");
                      }}
                    >
                      Load code
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 py-6 text-sm text-ink-2">
                <History size={15} aria-hidden /> No submissions yet. Your last 20 are saved to your account.
              </p>
            )}
          </div>
        </section>

        <div className="min-w-0 lg:sticky lg:top-[4.5rem] lg:self-start">
          <Solver problem={problem} codeId={problem.slug} loadRequest={loadReq} />
        </div>
      </div>
    </div>
  );
}
