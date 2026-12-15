"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Loader2, Play, Server } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { ARENA_LANGUAGES, LANGUAGE_BY_ID, SCRATCH_STARTERS } from "@/lib/arena/languages";
import { getPreferredLanguage, loadCode, saveCode, setPreferredLanguage } from "@/lib/arena/progress";
import { getJudgeStatus, preloadRuntime, runProgram, type JudgeStatus } from "@/lib/arena/runner";
import type { ArenaLanguage, RunOutcome } from "@/lib/arena/types";
import { CodeEditor } from "./CodeEditor";
import { OutcomeView } from "./Solver";

const SCRATCH_TIME_LIMIT_MS = 5000;

export function Scratchpad({ url, title }: { url: string | null; title: string }) {
  const id = url ? `url:${url}` : "scratch";
  const [hydrated, setHydrated] = useState(false);
  const [lang, setLang] = useState<ArenaLanguage>("javascript");
  const [code, setCode] = useState(SCRATCH_STARTERS.javascript);
  const [stdin, setStdin] = useState("");
  const [out, setOut] = useState<RunOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [judge, setJudge] = useState<JudgeStatus | null>(null);

  useEffect(() => {
    const l = getPreferredLanguage() ?? "javascript";
    setLang(l);
    setCode(loadCode(id, l) ?? SCRATCH_STARTERS[l]);
    setStdin(loadCode(id, "stdin") ?? "");
    setHydrated(true);
    getJudgeStatus().then(setJudge);
  }, [id]);

  useEffect(() => {
    if (hydrated && lang === "python") preloadRuntime("python", setStatus);
  }, [hydrated, lang]);

  const needsJudge = LANGUAGE_BY_ID[lang].runtime === "judge" && !judge?.available;

  const run = useCallback(async () => {
    if (busy || needsJudge) return;
    setBusy(true);
    setOut(null);
    setStatus("Running…");
    const o = await runProgram(lang, code, stdin, SCRATCH_TIME_LIMIT_MS, (s) => s && setStatus(s));
    setOut(o);
    setStatus(null);
    setBusy(false);
  }, [busy, needsJudge, lang, code, stdin]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.defaultPrevented) {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run]);

  let host = "";
  try {
    host = url ? new URL(url).hostname.replace(/^www\./, "") : "";
  } catch {
    /* ignore */
  }

  return (
    <div>
      <Link href="/arena" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">
        <ArrowLeft size={12} aria-hidden /> Practice arena
      </Link>
      <PageHeader
        title={title || "Scratchpad"}
        sub={
          url ? (
            <a href={url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-accent underline underline-offset-2">
              Open the original problem on {host} <ExternalLink size={12} aria-hidden />
            </a>
          ) : (
            "A free editor for any problem. Paste the input, run, and read the output. There are no hidden tests here."
          )
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="card flex min-w-0 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
            <select
              className="input !w-32 !py-1 sm:!w-40"
              value={lang}
              aria-label="Language"
              onChange={(e) => {
                const l = e.target.value as ArenaLanguage;
                setLang(l);
                setPreferredLanguage(l);
                setCode(loadCode(id, l) ?? SCRATCH_STARTERS[l]);
              }}
            >
              {ARENA_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                  {l.runtime === "judge" && judge && !judge.available ? " (needs a judge server)" : ""}
                </option>
              ))}
            </select>
            <span className="min-w-0 flex-1 truncate text-xs text-ink-2" aria-live="polite">
              {status ?? "Code is saved to your account for this problem and language."}
            </span>
            <button className="btn btn-primary !py-1" onClick={run} disabled={busy || needsJudge || !hydrated} title="Run (Ctrl/⌘+Enter)">
              {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Play size={14} aria-hidden />} Run
            </button>
          </div>
          {needsJudge && (
            <div className="flex items-start gap-2 border-b border-line bg-surface-2 px-3 py-2 text-xs text-ink-2">
              <Server size={14} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                {LANGUAGE_BY_ID[lang].label} needs a judge server (<code>PISTON_URL</code> or <code>JUDGE0_URL</code>). JavaScript and Python run in your browser.
              </span>
            </div>
          )}
          <div className="h-[min(62vh,560px)] min-h-[320px]">
            {hydrated ? (
              <CodeEditor
                value={code}
                language={lang}
                onChange={(c) => {
                  setCode(c);
                  saveCode(id, lang, c);
                }}
                onRun={run}
                className="h-full"
                ariaLabel="Scratchpad code"
              />
            ) : (
              <div className="h-full bg-surface-2" aria-hidden />
            )}
          </div>
        </div>
        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="mb-2 text-sm font-semibold">Input</h2>
            <textarea
              className="input min-h-40 font-mono text-xs"
              placeholder="Paste the sample input here"
              value={stdin}
              spellCheck={false}
              aria-label="Program input"
              onChange={(e) => {
                setStdin(e.target.value);
                saveCode(id, "stdin", e.target.value);
              }}
            />
          </div>
          <div className="card p-4">
            <h2 className="mb-2 text-sm font-semibold">Output</h2>
            {out ? <OutcomeView o={out} /> : <p className="text-xs text-ink-2">Run your code to see its output here. Time limit {SCRATCH_TIME_LIMIT_MS / 1000} s.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
