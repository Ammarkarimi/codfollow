"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loader2, Play, RotateCcw, Send, Server } from "lucide-react";
import { recordActivity } from "@/lib/activity";
import { arenaRef } from "@/lib/arena/catalog";
import { overallVerdict, verdictFor } from "@/lib/arena/judge";
import { ARENA_LANGUAGES, LANGUAGE_BY_ID, STARTERS, timeLimitFor } from "@/lib/arena/languages";
import { addSubmission, clearCode, getPreferredLanguage, loadCode, markAttempt, markSolved, saveCode, setPreferredLanguage } from "@/lib/arena/progress";
import { getJudgeStatus, preloadRuntime, runProgram, type JudgeStatus } from "@/lib/arena/runner";
import type { ArenaLanguage, ArenaProblem, RunOutcome, TestResult, Verdict } from "@/lib/arena/types";
import { verdictColor } from "./bits";
import { CodeEditor } from "./CodeEditor";

interface Results {
  kind: "run" | "submit";
  verdict: Verdict | null;
  tests: TestResult[];
  passed: number;
  total: number;
  maxTime: number;
  /** Set when the run could not happen at all (runtime failed to load, judge unreachable). */
  error?: string;
}

export interface LoadRequest {
  code: string;
  language: ArenaLanguage;
  nonce: number;
}

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function Solver({
  problem,
  codeId,
  active = true,
  loadRequest,
  onJudged,
  editorClass = "h-[min(56vh,520px)] min-h-[300px]",
}: {
  problem: ArenaProblem;
  /** Draft storage id: the slug on problem pages, a per-session id in mock interviews. */
  codeId: string;
  /** Only the active solver reacts to the global Ctrl/Cmd+Enter shortcut. */
  active?: boolean;
  loadRequest?: LoadRequest | null;
  onJudged?: (verdict: Verdict, language: ArenaLanguage) => void;
  editorClass?: string;
}) {
  const [hydrated, setHydrated] = useState(false);
  const [lang, setLang] = useState<ArenaLanguage>("javascript");
  const [code, setCode] = useState(STARTERS.javascript);
  const [judge, setJudge] = useState<JudgeStatus | null>(null);
  const [busy, setBusy] = useState<null | "run" | "submit" | "custom">(null);
  const [status, setStatus] = useState<string | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [tab, setTab] = useState<"results" | "custom">("results");
  const [customInput, setCustomInput] = useState(problem.samples[0]?.input ?? "");
  const [customOut, setCustomOut] = useState<RunOutcome | null>(null);
  const [mod, setMod] = useState("Ctrl");
  // Latest code for keyboard shortcuts and async runs (updated after each commit, never during render).
  const codeRef = useRef(code);
  useLayoutEffect(() => {
    codeRef.current = code;
  }, [code]);

  // Load the preferred language and the saved draft once on the client.
  useEffect(() => {
    const l = getPreferredLanguage() ?? "javascript";
    setLang(l);
    setCode(loadCode(codeId, l) ?? STARTERS[l]);
    setMod(isMac() ? "⌘" : "Ctrl");
    setHydrated(true);
    getJudgeStatus().then(setJudge);
  }, [codeId]);

  useEffect(() => {
    if (hydrated && lang === "python") preloadRuntime("python", setStatus);
  }, [hydrated, lang]);

  useEffect(() => {
    if (!loadRequest) return;
    setLang(loadRequest.language);
    setCode(loadRequest.code);
    saveCode(codeId, loadRequest.language, loadRequest.code);
  }, [loadRequest, codeId]);

  const info = LANGUAGE_BY_ID[lang];
  const needsJudge = info.runtime === "judge" && !judge?.available;
  const tl = timeLimitFor(problem.timeLimitMs, lang);

  const changeLanguage = (l: ArenaLanguage) => {
    setLang(l);
    setPreferredLanguage(l);
    setCode(loadCode(codeId, l) ?? STARTERS[l]);
    setResults(null);
  };

  const onCode = useCallback(
    (c: string) => {
      setCode(c);
      saveCode(codeId, lang, c);
    },
    [codeId, lang],
  );

  const execute = useCallback(
    async (kind: "run" | "submit") => {
      if (busy || needsJudge) return;
      const src = codeRef.current;
      setBusy(kind);
      setTab("results");
      const cases = [
        ...problem.samples.map((s, i) => ({ ...s, hidden: false, index: i + 1 })),
        ...(kind === "submit" ? problem.tests.map((t, i) => ({ ...t, explanation: "", hidden: true, index: i + 1 })) : []),
      ];
      const out: Results = { kind, verdict: null, tests: [], passed: 0, total: cases.length, maxTime: 0 };
      setResults({ ...out });
      for (const [i, c] of cases.entries()) {
        setStatus(`${kind === "run" ? "Running" : "Judging"} ${c.hidden ? `test ${c.index}` : `sample ${c.index}`} (${i + 1} of ${cases.length})…`);
        const o = await runProgram(lang, src, c.input, tl, (s) => s && setStatus(s));
        if (o.status === "unavailable") {
          out.error = o.message;
          break;
        }
        const verdict = verdictFor(o, c.output);
        const showData = !c.hidden;
        out.tests.push({
          index: c.index,
          hidden: c.hidden,
          verdict,
          timeMs: o.timeMs,
          ...(showData ? { input: c.input, expected: c.output, got: o.stdout, stderr: o.stderr } : {}),
          message: o.message,
        });
        out.maxTime = Math.max(out.maxTime, o.timeMs);
        if (verdict === "Accepted") out.passed++;
        setResults({ ...out, tests: [...out.tests] });
        if (verdict === "Compilation error") break;
        if (kind === "submit" && verdict !== "Accepted") break;
      }
      setStatus(null);
      if (!out.error) out.verdict = overallVerdict(out.tests.map((t) => t.verdict));
      setResults({ ...out, tests: [...out.tests] });
      setBusy(null);

      if (kind !== "submit" || out.error || !out.verdict) return;
      const failed = out.tests.find((t) => t.verdict !== "Accepted");
      addSubmission(problem.slug, {
        language: lang,
        verdict: out.verdict,
        passed: out.passed,
        total: out.total,
        timeMs: out.maxTime,
        failedAt: failed ? (failed.hidden ? problem.samples.length + failed.index : failed.index) : undefined,
        code: src,
      });
      const base = { ref: arenaRef(problem.slug), title: problem.title };
      if (out.verdict === "Accepted") {
        const { firstSolve } = markSolved(problem.slug, lang);
        recordActivity({ ...base, kind: "arena_solve", meta: { difficulty: problem.difficulty, language: lang, firstSolve } });
      } else {
        markAttempt(problem.slug);
        recordActivity({ ...base, kind: "arena_attempt", meta: { difficulty: problem.difficulty, language: lang, verdict: out.verdict } });
      }
      onJudged?.(out.verdict, lang);
    },
    [busy, needsJudge, problem, lang, tl, onJudged],
  );

  const runCustom = useCallback(async () => {
    if (busy || needsJudge) return;
    setBusy("custom");
    setTab("custom");
    setCustomOut(null);
    setStatus("Running…");
    const o = await runProgram(lang, codeRef.current, customInput, tl, (s) => s && setStatus(s));
    setCustomOut(o);
    setStatus(null);
    setBusy(null);
  }, [busy, needsJudge, lang, customInput, tl]);

  const run = useCallback(() => execute("run"), [execute]);
  const submit = useCallback(() => execute("submit"), [execute]);

  // Ctrl/Cmd+Enter anywhere on the page (the editor handles its own keymap and marks the event handled).
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || e.defaultPrevented) return;
      e.preventDefault();
      if (e.shiftKey) submit();
      else run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, run, submit]);

  return (
    <div className="card flex min-w-0 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <select
          className="input !w-[7.4rem] !py-1 sm:!w-40"
          value={lang}
          onChange={(e) => changeLanguage(e.target.value as ArenaLanguage)}
          aria-label="Language"
        >
          {ARENA_LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
              {l.runtime === "judge" && judge && !judge.available ? " (needs a judge server)" : ""}
            </option>
          ))}
        </select>
        <button
          className="btn !px-2 !py-1"
          title="Reset to the starter template"
          aria-label="Reset code"
          onClick={() => {
            if (!confirm("Replace your code with the starter template?")) return;
            clearCode(codeId, lang);
            setCode(STARTERS[lang]);
          }}
        >
          <RotateCcw size={14} aria-hidden />
        </button>
        <span className="order-last min-w-0 basis-full truncate text-xs text-ink-2 empty:hidden sm:order-none sm:basis-auto sm:flex-1" aria-live="polite">
          {status}
        </span>
        <button className="btn ml-auto !px-2.5 !py-1" onClick={run} disabled={!!busy || needsJudge || !hydrated} title={`Run the samples (${mod}+Enter)`}>
          {busy === "run" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Play size={14} aria-hidden />} Run
        </button>
        <button className="btn btn-primary !px-2.5 !py-1" onClick={submit} disabled={!!busy || needsJudge || !hydrated} title={`Run every test (${mod}+Shift+Enter)`}>
          {busy === "submit" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Send size={14} aria-hidden />} Submit
        </button>
      </div>

      {needsJudge && (
        <div className="flex items-start gap-2 border-b border-line bg-surface-2 px-3 py-2 text-xs text-ink-2">
          <Server size={14} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            {info.label} needs a judge server. JavaScript and Python run right here in your browser; C++ and Java are compiled by a self-hosted
            Piston or Judge0 that the site owner connects with <code>PISTON_URL</code> or <code>JUDGE0_URL</code>. You can still write and save code.
          </span>
        </div>
      )}

      <div className={editorClass}>
        {hydrated ? (
          <CodeEditor value={code} language={lang} onChange={onCode} onRun={run} onSubmit={submit} className="h-full" ariaLabel={`${problem.title} solution`} />
        ) : (
          <div className="h-full bg-surface-2" aria-hidden />
        )}
      </div>

      <div className="border-t border-line">
        <div className="flex items-center gap-1 px-3 pt-2 text-xs" role="tablist">
          {(["results", "custom"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              className={`rounded-md px-2.5 py-1 ${tab === t ? "bg-accent-soft font-medium text-ink" : "text-ink-2 hover:bg-surface-2"}`}
              onClick={() => setTab(t)}
            >
              {t === "results" ? "Results" : "Custom input"}
            </button>
          ))}
          <span className="ml-auto hidden text-ink-3 sm:inline">
            {mod}+Enter run · {mod}+Shift+Enter submit
          </span>
        </div>
        <div className="max-h-[42vh] min-h-[120px] overflow-y-auto p-3">
          {tab === "results" ? (
            <ResultsView results={results} busy={busy === "run" || busy === "submit"} />
          ) : (
            <div className="space-y-2">
              <textarea
                className="input min-h-24 font-mono text-xs"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    runCustom();
                  }
                }}
                aria-label="Custom input"
                spellCheck={false}
              />
              <button className="btn !py-1" onClick={runCustom} disabled={!!busy || needsJudge || !hydrated}>
                {busy === "custom" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Play size={14} aria-hidden />} Run with this input
              </button>
              {customOut && <OutcomeView o={customOut} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Pre({ label, text, tone }: { label: string; text: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-[11px] font-medium text-ink-3">{label}</div>
      <pre className="max-h-40 overflow-auto rounded-md border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs" style={tone ? { color: tone } : undefined}>
        {text === "" ? <span className="text-ink-3">(empty)</span> : text.replace(/\n$/, "")}
      </pre>
    </div>
  );
}

/** Output of a single custom run (no expected answer). */
export function OutcomeView({ o }: { o: RunOutcome }) {
  const label = { ok: "Finished", tle: "Time limit exceeded", re: "Runtime error", ce: "Compilation error", unavailable: "Could not run" }[o.status];
  const color = o.status === "ok" ? "var(--good-ink)" : o.status === "tle" ? "var(--warning-ink)" : "var(--critical-ink)";
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium" style={{ color }}>
        {label} <span className="text-xs font-normal text-ink-2 tabular">· {o.timeMs} ms</span>
      </div>
      {o.status !== "ce" && o.status !== "unavailable" && <Pre label="Output" text={o.stdout} />}
      {o.stderr && <Pre label="Debug output (stderr)" text={o.stderr} />}
      {o.message && <Pre label={o.status === "ce" ? "Compiler" : "Error"} text={o.message} tone="var(--critical-ink)" />}
    </div>
  );
}

function ResultsView({ results, busy }: { results: Results | null; busy: boolean }) {
  if (!results)
    return <p className="text-xs text-ink-2">Run checks your code against the samples. Submit runs every hidden test as well and records the result.</p>;
  if (results.error) return <p className="text-sm" style={{ color: "var(--critical-ink)" }}>{results.error}</p>;
  const v = results.verdict;
  const failed = results.tests.find((t) => t.verdict !== "Accepted");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-base font-semibold" style={{ color: verdictColor(v ?? "Running") }}>
          {v ?? "Running…"}
        </span>
        <span className="text-xs text-ink-2 tabular">
          {results.kind === "run" ? "Samples" : "Tests"} passed {results.passed}/{results.total}
          {results.tests.length ? ` · slowest ${results.maxTime} ms` : ""}
        </span>
      </div>

      {results.kind === "submit" && failed?.hidden && !busy && (
        <div className="text-sm text-ink-2">
          {failed.verdict} on hidden test {failed.index}. Hidden tests are not shown. Re-read the constraints and try the edge cases: smallest
          sizes, equal values, extremes.
          {failed.message && <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs" style={{ color: "var(--critical-ink)" }}>{failed.message}</pre>}
        </div>
      )}

      <ul className="flex flex-wrap gap-1.5" aria-label="Per-test results">
        {results.tests.map((t) => (
          <li key={`${t.hidden}-${t.index}`} className="chip !py-0.5 tabular" style={{ borderColor: verdictColor(t.verdict), color: t.verdict === "Accepted" ? undefined : verdictColor(t.verdict) }} title={t.verdict}>
            <span aria-hidden style={{ color: verdictColor(t.verdict) }}>
              {t.verdict === "Accepted" ? "✓" : "✗"}
            </span>
            {t.hidden ? `Test ${t.index}` : `Sample ${t.index}`} · {t.timeMs} ms
          </li>
        ))}
        {busy && (
          <li className="chip !py-0.5">
            <Loader2 size={12} className="animate-spin" aria-hidden /> running
          </li>
        )}
      </ul>

      {results.tests
        .filter((t) => !t.hidden && (t.verdict !== "Accepted" || results.kind === "run"))
        .map((t) => (
          <div key={t.index} className="rounded-lg border border-line p-2.5">
            <div className="mb-2 text-xs font-medium">
              Sample {t.index}: <span style={{ color: verdictColor(t.verdict) }}>{t.verdict}</span>
              <span className="text-ink-3 tabular"> · {t.timeMs} ms</span>
            </div>
            {t.verdict === "Compilation error" || (t.verdict === "Runtime error" && !t.got) ? null : (
              <div className="grid gap-2 sm:grid-cols-3">
                <Pre label="Input" text={t.input ?? ""} />
                <Pre label="Expected" text={t.expected ?? ""} />
                <Pre label="Your output" text={t.got ?? ""} tone={t.verdict === "Wrong answer" ? "var(--critical-ink)" : undefined} />
              </div>
            )}
            {t.stderr && (
              <div className="mt-2">
                <Pre label="Debug output (stderr)" text={t.stderr} />
              </div>
            )}
            {t.message && (
              <div className="mt-2">
                <Pre label={t.verdict === "Compilation error" ? "Compiler" : "Error"} text={t.message} tone="var(--critical-ink)" />
              </div>
            )}
          </div>
        ))}
    </div>
  );
}
