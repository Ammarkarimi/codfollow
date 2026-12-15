"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, Circle, Flag, Loader2, Timer } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { recordActivity } from "@/lib/activity";
import { ARENA_PROBLEMS, type ArenaSummary } from "@/lib/arena/catalog";
import { getArenaProgress } from "@/lib/arena/progress";
import type { ArenaDifficulty, ArenaProblem } from "@/lib/arena/types";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { DifficultyTag, ProblemStatement } from "./bits";
import { Solver } from "./Solver";

const MIXES: { id: string; label: string; diffs: ArenaDifficulty[]; hint: string }[] = [
  { id: "easy-medium", label: "1 Easy + 1 Medium", diffs: ["Easy", "Medium"], hint: "A typical phone screen" },
  { id: "medium-medium", label: "2 Medium", diffs: ["Medium", "Medium"], hint: "A standard onsite round" },
  { id: "medium-hard", label: "1 Medium + 1 Hard", diffs: ["Medium", "Hard"], hint: "A stretch round" },
];
const DURATIONS = [45, 60, 90];

interface MockSession {
  id: string;
  mix: string;
  minutes: number;
  slugs: string[];
  startedAt: number;
  endedAt?: number;
  solved: Record<string, boolean>;
  recorded?: boolean;
}

const KEY = "cf:arena-mock";

/** Two different problems for the mix, unsolved ones first. */
export function pickMockProblems(diffs: ArenaDifficulty[], solved: (slug: string) => boolean, rand: () => number = Math.random): ArenaSummary[] {
  const picked: ArenaSummary[] = [];
  for (const d of diffs) {
    const all = ARENA_PROBLEMS.filter((p) => p.difficulty === d && !picked.includes(p));
    const fresh = all.filter((p) => !solved(p.slug));
    const pool = fresh.length ? fresh : all;
    if (pool.length) picked.push(pool[Math.floor(rand() * pool.length)]);
  }
  return picked;
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function MockInterview() {
  const [session, setSession, hydrated] = useLocalStorage<MockSession | null>(KEY, null);
  const [mix, setMix] = useState(MIXES[0].id);
  const [minutes, setMinutes] = useState(60);

  if (!hydrated) return null;
  if (session && !session.endedAt) return <Running session={session} setSession={setSession} />;
  if (session?.endedAt) return <Summary session={session} setSession={setSession} />;

  return (
    <div className="max-w-3xl">
      <Link href="/arena" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">
        <ArrowLeft size={12} aria-hidden /> Practice arena
      </Link>
      <PageHeader title="Mock interview" sub="Two problems you haven't solved yet, a countdown, and no peeking at hints. Submissions count toward your progress." />
      <div className="card p-5">
        <h2 className="text-sm font-semibold">Problem mix</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {MIXES.map((m) => (
            <label key={m.id} className={`cursor-pointer rounded-lg border p-3 text-sm ${mix === m.id ? "border-[var(--accent)] bg-accent-soft" : "border-line hover:bg-surface-2"}`}>
              <input type="radio" name="mix" className="sr-only" checked={mix === m.id} onChange={() => setMix(m.id)} />
              <div className="font-medium">{m.label}</div>
              <div className="mt-0.5 text-xs text-ink-2">{m.hint}</div>
            </label>
          ))}
        </div>
        <h2 className="mt-5 text-sm font-semibold">Duration</h2>
        <div className="mt-2 flex gap-2">
          {DURATIONS.map((d) => (
            <button key={d} className={`btn ${minutes === d ? "btn-primary" : ""}`} onClick={() => setMinutes(d)} aria-pressed={minutes === d}>
              {d} min
            </button>
          ))}
        </div>
        <button
          className="btn btn-primary mt-6"
          onClick={() => {
            const m = MIXES.find((x) => x.id === mix)!;
            const prog = getArenaProgress();
            const picks = pickMockProblems(m.diffs, (s) => prog.problems[s]?.status === "solved");
            setSession({ id: Date.now().toString(36), mix, minutes, slugs: picks.map((p) => p.slug), startedAt: Date.now(), solved: {} });
          }}
        >
          <Timer size={15} aria-hidden /> Start the clock
        </button>
        <p className="mt-3 text-xs text-ink-2">The session survives a page reload. You can end it early; it ends by itself when time is up.</p>
      </div>
    </div>
  );
}

type SetSession = (v: MockSession | null | ((p: MockSession | null) => MockSession | null)) => void;

/** Sessions already reported in this tab (guards React's double-invoked effects in development). */
const reported = new Set<string>();

function Running({ session, setSession }: { session: MockSession; setSession: SetSession }) {
  const [problems, setProblems] = useState<Record<string, ArenaProblem>>({});
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const deadline = session.startedAt + session.minutes * 60_000;

  useEffect(() => {
    let cancelled = false;
    Promise.all(session.slugs.map((s) => fetch(`/arena/data/${s}`).then((r) => (r.ok ? (r.json() as Promise<ArenaProblem>) : Promise.reject(new Error(r.statusText))))))
      .then((list) => !cancelled && setProblems(Object.fromEntries(list.map((p) => [p.slug, p]))))
      .catch((e) => !cancelled && setError(`Could not load the problems: ${(e as Error).message}`));
    return () => {
      cancelled = true;
    };
  }, [session.slugs]);

  const end = useCallback(() => {
    setSession((s) => (s && !s.endedAt ? { ...s, endedAt: Math.min(Date.now(), s.startedAt + s.minutes * 60_000) } : s));
  }, [setSession]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (now >= deadline) end();
  }, [now, deadline, end]);

  const left = deadline - now;
  const solvedCount = session.slugs.filter((s) => session.solved[s]).length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Timer size={16} className="text-accent" aria-hidden /> Mock interview
        </div>
        <div
          className="rounded-lg border border-line bg-surface px-3 py-1 font-mono text-lg font-semibold tabular"
          style={{ color: left < 5 * 60_000 ? "var(--critical-ink)" : undefined }}
          role="timer"
          aria-label="Time left"
        >
          {mmss(left)}
        </div>
        <span className="text-xs text-ink-2 tabular">
          Solved {solvedCount}/{session.slugs.length}
        </span>
        <button
          className="btn ml-auto"
          onClick={() => {
            if (confirm("End the interview now?")) end();
          }}
        >
          <Flag size={15} aria-hidden /> End interview
        </button>
      </div>

      <div className="mb-3 flex gap-1 border-b border-line" role="tablist">
        {session.slugs.map((s, i) => {
          const p = problems[s];
          return (
            <button
              key={s}
              role="tab"
              aria-selected={active === i}
              onClick={() => setActive(i)}
              className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm ${active === i ? "border-[var(--accent)] font-medium" : "border-transparent text-ink-2 hover:text-ink"}`}
            >
              {session.solved[s] ? <CheckCircle2 size={14} style={{ color: "var(--good-ink)" }} aria-label="Solved" /> : <Circle size={14} className="text-ink-3" aria-hidden />}
              Problem {i + 1}
              {p && <DifficultyTag d={p.difficulty} />}
            </button>
          );
        })}
      </div>

      {error && <p className="text-sm" style={{ color: "var(--critical-ink)" }}>{error}</p>}
      {session.slugs.map((s, i) => {
        const p = problems[s];
        if (!p) return active === i && !error ? <Loader2 key={s} size={18} className="animate-spin text-ink-3" aria-label="Loading" /> : null;
        return (
          <div key={s} className={`grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] ${active === i ? "" : "hidden"}`}>
            <section className="card min-w-0 px-4 py-4 sm:px-5 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
              <h2 className="mb-3 text-lg font-semibold tracking-tight">{p.title}</h2>
              <ProblemStatement problem={p} />
            </section>
            <div className="min-w-0">
              <Solver
                problem={p}
                codeId={`mock-${session.id}:${p.slug}`}
                active={active === i}
                onJudged={(v) => {
                  if (v === "Accepted") setSession((cur) => (cur ? { ...cur, solved: { ...cur.solved, [s]: true } } : cur));
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Summary({ session, setSession }: { session: MockSession; setSession: SetSession }) {
  const used = Math.max(1, Math.round(((session.endedAt ?? session.startedAt) - session.startedAt) / 60_000));
  const solved = session.slugs.filter((s) => session.solved[s]).length;
  const items = useMemo(() => session.slugs.map((s) => ARENA_PROBLEMS.find((p) => p.slug === s)).filter(Boolean) as ArenaSummary[], [session.slugs]);

  // Record the finished interview exactly once.
  useEffect(() => {
    if (session.recorded || reported.has(session.id)) return;
    reported.add(session.id);
    const mix = MIXES.find((m) => m.id === session.mix);
    recordActivity({
      kind: "mock_done",
      ref: `arena:mock-${session.id}`,
      title: `Mock interview (${mix?.label ?? session.mix})`,
      meta: { solved, total: session.slugs.length, minutes: used, duration: session.minutes, difficulty: mix?.diffs.join("+") ?? "" },
    });
    setSession((cur) => (cur && cur.id === session.id ? { ...cur, recorded: true } : cur));
  }, [session, solved, used, setSession]);

  return (
    <div className="max-w-3xl">
      <PageHeader title="Interview finished" sub={`${solved} of ${session.slugs.length} solved in ${used} of ${session.minutes} minutes.`} />
      <div className="card divide-y divide-[var(--border)]">
        {items.map((p) => (
          <div key={p.slug} className="flex items-center gap-3 px-4 py-3 text-sm">
            {session.solved[p.slug] ? <CheckCircle2 size={16} style={{ color: "var(--good-ink)" }} aria-label="Solved" /> : <Circle size={16} className="text-ink-3" aria-label="Not solved" />}
            <Link href={`/arena/${p.slug}`} className="font-medium hover:underline">
              {p.title}
            </Link>
            <DifficultyTag d={p.difficulty} />
            <span className="ml-auto text-xs text-ink-2">{session.solved[p.slug] ? "Accepted" : "Not solved"}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-2">
        Unsolved problems stay open in the arena: your interview code is kept separately, so the problem page starts from your own draft.
      </p>
      <div className="mt-4 flex gap-2">
        <button className="btn btn-primary" onClick={() => setSession(null)}>
          <Timer size={15} aria-hidden /> Start another
        </button>
        <Link href="/arena" className="btn">
          Back to the arena
        </Link>
      </div>
    </div>
  );
}
