"use client";

import { Fragment, useSyncExternalStore, type ReactNode } from "react";
import { CheckCircle2, Circle, CircleDot } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { EMPTY_ARENA_PROGRESS, getArenaProgress, subscribeArenaProgress, type ArenaProgress } from "@/lib/arena/progress";
import type { ArenaDifficulty, ArenaProblem, Verdict } from "@/lib/arena/types";

/** Live arena progress from localStorage (empty during SSR and the first client render). */
export function useArenaProgress(): ArenaProgress {
  return useSyncExternalStore(subscribeArenaProgress, getArenaProgress, () => EMPTY_ARENA_PROGRESS);
}

const ORD: Record<ArenaDifficulty, string> = { Easy: "var(--ord-1)", Medium: "var(--ord-2)", Hard: "var(--ord-3)" };

export function DifficultyTag({ d, className = "" }: { d: ArenaDifficulty; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs text-ink-2 ${className}`}>
      <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: ORD[d] }} />
      {d}
    </span>
  );
}

export function StatusIcon({ status, size = 16 }: { status?: "solved" | "attempted"; size?: number }) {
  if (status === "solved") return <CheckCircle2 size={size} style={{ color: "var(--good-ink)" }} aria-label="Solved" />;
  if (status === "attempted") return <CircleDot size={size} style={{ color: "var(--warning-ink)" }} aria-label="Attempted" />;
  return <Circle size={size} className="text-ink-3" aria-label="Not started" />;
}

export const verdictColor = (v: Verdict | "Running") =>
  v === "Accepted" ? "var(--good-ink)" : v === "Time limit exceeded" ? "var(--warning-ink)" : v === "Running" ? "var(--text-2)" : "var(--critical-ink)";

/* ---------- statement markup ---------- */

/** Inline markup: `code`, **bold**, x^2 / 10^(n) superscripts and a_i / L_(n−1) subscripts. */
export function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  text.split(/(`[^`]+`)/g).forEach((chunk, i) => {
    if (!chunk) return;
    if (chunk.startsWith("`") && chunk.endsWith("`") && chunk.length > 1) {
      parts.push(
        <code key={i} className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[0.85em]">
          {chunk.slice(1, -1)}
        </code>,
      );
      return;
    }
    const re = /\*\*([^*]+)\*\*|\^(\([^)]+\)|[A-Za-z0-9]+)|(?<=[A-Za-z])_(\([^)]+\)|[A-Za-z0-9]+)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(chunk))) {
      if (m.index > last) parts.push(chunk.slice(last, m.index));
      const strip = (s: string) => s.replace(/^\((.*)\)$/, "$1");
      if (m[1] !== undefined) parts.push(<strong key={`${i}-${m.index}`}>{m[1]}</strong>);
      else if (m[2] !== undefined) parts.push(<sup key={`${i}-${m.index}`}>{strip(m[2])}</sup>);
      else parts.push(<sub key={`${i}-${m.index}`}>{strip(m[3])}</sub>);
      last = m.index + m[0].length;
    }
    if (last < chunk.length) parts.push(chunk.slice(last));
  });
  return <>{parts.map((p, i) => (typeof p === "string" ? <Fragment key={`t${i}`}>{p}</Fragment> : p))}</>;
}

/** Block markup: blank line = paragraph, lines starting with "- " = bullet list. */
export function Markup({ text }: { text: string }) {
  return (
    <div className="space-y-3">
      {text.split(/\n\s*\n/).map((block, i) => {
        const ls = block.split("\n");
        if (ls.every((l) => l.trim().startsWith("- ")))
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {ls.map((l, j) => (
                <li key={j}>
                  <Inline text={l.trim().slice(2)} />
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i}>
            <Inline text={block.replace(/\n/g, " ")} />
          </p>
        );
      })}
    </div>
  );
}

function IoBlock({ label, text }: { label: string; text: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center text-xs font-medium text-ink-2">
        {label}
        <CopyButton text={text} label="Copy" className="ml-auto inline-flex items-center gap-1 text-[11px] text-ink-3 hover:text-ink" />
      </div>
      <pre className="max-h-48 overflow-auto rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs leading-relaxed">{text.replace(/\n$/, "")}</pre>
    </div>
  );
}

export function ProblemStatement({ problem }: { problem: ArenaProblem }) {
  return (
    <div className="space-y-5 text-sm leading-relaxed">
      <Markup text={problem.statement} />
      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-ink-3">Input</h3>
        <Markup text={problem.input} />
      </section>
      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-ink-3">Output</h3>
        <Markup text={problem.output} />
      </section>
      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-ink-3">Constraints</h3>
        <ul className="list-disc space-y-0.5 pl-5">
          {problem.constraints.map((c) => (
            <li key={c} className="tabular">
              <Inline text={c} />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-3">
          Time limit {problem.timeLimitMs / 1000} s per test (Python ×3, Java ×2). Output is compared line by line; trailing spaces and blank lines are ignored.
        </p>
      </section>
      {problem.samples.map((s, i) => (
        <section key={i}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-3">Sample {i + 1}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <IoBlock label="Input" text={s.input} />
            <IoBlock label="Output" text={s.output} />
          </div>
          <p className="mt-2 text-ink-2">
            <Inline text={s.explanation} />
          </p>
        </section>
      ))}
    </div>
  );
}
