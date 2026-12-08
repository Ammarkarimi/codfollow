/**
 * Client-side execution for the arena (browser only).
 *  - JavaScript and Python run in Web Workers (public/runners/*.js). One worker per language is kept for
 *    the life of the tab, so Pyodide downloads once; on a timeout the worker is terminated and recreated.
 *  - C++ and Java go to POST /api/run, which forwards to a self-hosted Piston or Judge0. User code is
 *    never executed inside the Next.js server process.
 */
import { LANGUAGE_BY_ID } from "./languages";
import type { ArenaLanguage, RunOutcome } from "./types";

type OnStatus = (text: string | null) => void;

/** Extra wall-clock slack before a worker is killed (message passing, GC pauses). */
const GRACE_MS = 150;

interface WorkerMsg {
  type: "ready" | "status" | "fatal" | "started" | "result";
  id?: number;
  text?: string;
  message?: string;
  stdout?: string;
  stderr?: string;
  error?: string | null;
  timeMs?: number;
}

class WorkerRunner {
  private worker: Worker | null = null;
  private booting: Promise<void> | null = null;
  private seq = 0;
  private onStatus: OnStatus | null = null;
  private loaded = false;

  constructor(
    private readonly url: string,
    private readonly label: string,
  ) {}

  /** True once the runtime has loaded at least once in this tab. */
  get warm() {
    return this.loaded;
  }

  private reset() {
    this.worker?.terminate();
    this.worker = null;
    this.booting = null;
  }

  private boot(): Promise<void> {
    if (this.booting) return this.booting;
    const w = new Worker(this.url);
    this.worker = w;
    this.booting = new Promise<void>((resolve, reject) => {
      const onMsg = (e: MessageEvent<WorkerMsg>) => {
        const m = e.data;
        if (m.type === "status") this.onStatus?.(this.loaded ? `Restarting ${this.label}…` : (m.text ?? null));
        else if (m.type === "ready") {
          w.removeEventListener("message", onMsg);
          this.loaded = true;
          this.onStatus?.(null);
          resolve();
        } else if (m.type === "fatal") {
          w.removeEventListener("message", onMsg);
          this.reset();
          reject(new Error(m.message || "runtime failed to load"));
        }
      };
      w.addEventListener("message", onMsg);
      w.addEventListener(
        "error",
        (e) => {
          e.preventDefault();
          this.reset();
          reject(new Error(e.message || "worker failed to start"));
        },
        { once: true },
      );
    });
    return this.booting;
  }

  /** Start loading the runtime ahead of the first run. */
  preload(onStatus?: OnStatus) {
    this.onStatus = onStatus ?? null;
    return this.boot().catch(() => undefined);
  }

  async run(code: string, stdin: string, timeLimitMs: number, onStatus?: OnStatus): Promise<RunOutcome> {
    this.onStatus = onStatus ?? null;
    if (!this.worker && this.loaded) onStatus?.(`Restarting ${this.label}…`);
    try {
      await this.boot();
    } catch (e) {
      return { status: "unavailable", stdout: "", stderr: "", timeMs: 0, message: `Could not start the ${this.label} runtime: ${(e as Error).message}. Check your connection and try again.` };
    }
    onStatus?.(null);
    const w = this.worker!;
    const id = ++this.seq;
    return new Promise<RunOutcome>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (o: RunOutcome) => {
        clearTimeout(timer);
        w.removeEventListener("message", onMsg);
        w.removeEventListener("error", onErr);
        resolve(o);
      };
      const onMsg = (e: MessageEvent<WorkerMsg>) => {
        const m = e.data;
        if (m.id !== id) return;
        if (m.type === "started") {
          timer = setTimeout(() => {
            this.reset();
            finish({ status: "tle", stdout: "", stderr: "", timeMs: timeLimitMs });
          }, timeLimitMs + GRACE_MS);
        } else if (m.type === "result") {
          const timeMs = Math.round(m.timeMs ?? 0);
          finish({
            status: m.error ? "re" : timeMs > timeLimitMs ? "tle" : "ok",
            stdout: m.stdout ?? "",
            stderr: m.stderr ?? "",
            timeMs,
            message: m.error ?? undefined,
          });
        }
      };
      const onErr = (e: ErrorEvent) => {
        e.preventDefault();
        this.reset();
        finish({ status: "re", stdout: "", stderr: "", timeMs: 0, message: e.message || "The runner crashed (out of memory or stack?)." });
      };
      w.addEventListener("message", onMsg);
      w.addEventListener("error", onErr);
      w.postMessage({ type: "run", id, code, stdin });
    });
  }
}

let jsRunner: WorkerRunner | null = null;
let pyRunner: WorkerRunner | null = null;

function browserRunner(lang: "javascript" | "python"): WorkerRunner {
  if (lang === "javascript") return (jsRunner ??= new WorkerRunner("/runners/js-runner.js", "JavaScript"));
  return (pyRunner ??= new WorkerRunner("/runners/py-runner.js", "Python"));
}

/** Warm up a browser runtime (Python takes a few seconds the first time). */
export function preloadRuntime(lang: ArenaLanguage, onStatus?: OnStatus) {
  if (lang === "javascript" || lang === "python") return browserRunner(lang).preload(onStatus);
  return Promise.resolve();
}

export const isRuntimeWarm = (lang: ArenaLanguage) => (lang === "javascript" || lang === "python" ? browserRunner(lang).warm : true);

/* ---------- judge server (C++ / Java) ---------- */

export interface JudgeStatus {
  available: boolean;
  provider: "piston" | "judge0" | null;
}

let judgeStatus: Promise<JudgeStatus> | null = null;

export function getJudgeStatus(): Promise<JudgeStatus> {
  judgeStatus ??= fetch("/api/run", { cache: "no-store" })
    .then((r) => r.json() as Promise<JudgeStatus>)
    .then((j) => ({ available: !!j.available, provider: j.provider ?? null }))
    .catch(() => ({ available: false, provider: null }));
  return judgeStatus;
}

async function runOnJudge(lang: "cpp" | "java", code: string, stdin: string, timeLimitMs: number): Promise<RunOutcome> {
  try {
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ language: lang, code, stdin, timeLimitMs }),
    });
    const j = (await res.json()) as Partial<RunOutcome> & { error?: string };
    if (!res.ok) return { status: "unavailable", stdout: "", stderr: "", timeMs: 0, message: j.error ?? `Judge server error (${res.status})` };
    return { status: j.status ?? "re", stdout: j.stdout ?? "", stderr: j.stderr ?? "", timeMs: j.timeMs ?? 0, message: j.message };
  } catch (e) {
    return { status: "unavailable", stdout: "", stderr: "", timeMs: 0, message: `Could not reach the judge server: ${(e as Error).message}` };
  }
}

/** Run one program on one input with the language's scaled time limit already applied by the caller. */
export function runProgram(lang: ArenaLanguage, code: string, stdin: string, timeLimitMs: number, onStatus?: OnStatus): Promise<RunOutcome> {
  if (LANGUAGE_BY_ID[lang].runtime === "judge") return runOnJudge(lang as "cpp" | "java", code, stdin, timeLimitMs);
  return browserRunner(lang as "javascript" | "python").run(code, stdin, timeLimitMs, onStatus);
}
