import { NextResponse, type NextRequest } from "next/server";

/**
 * C++ / Java execution for the practice arena. This route never runs user code itself: it forwards
 * the program to a self-hosted sandboxed judge.
 *
 *   PISTON_URL     e.g. http://piston:2000 (Piston v2; "/api/v2/execute" is appended unless present)
 *   JUDGE0_URL     e.g. http://judge0:2358, or a RapidAPI Judge0 CE URL
 *   JUDGE0_KEY     optional; sent as X-Auth-Token (and as X-RapidAPI-Key for rapidapi.com hosts)
 *   JUDGE0_CPP_ID / JUDGE0_JAVA_ID   optional language ids (defaults 54 = C++ GCC 9.2, 62 = Java OpenJDK 13)
 *
 * GET  → { available, provider }
 * POST { language: "cpp" | "java", code, stdin, timeLimitMs } → { status, stdout, stderr, timeMs, message? }
 *      status: ok | tle | re | ce. Responds 501 when no judge is configured.
 */
export const dynamic = "force-dynamic";

type Lang = "cpp" | "java";
type Outcome = { status: "ok" | "tle" | "re" | "ce"; stdout: string; stderr: string; timeMs: number; message?: string };

const MAX_CODE = 100_000;
const MAX_STDIN = 2_000_000;
const MAX_OUTPUT = 4_000_000;

function provider(): "piston" | "judge0" | null {
  if (process.env.PISTON_URL) return "piston";
  if (process.env.JUDGE0_URL) return "judge0";
  return null;
}

const clip = (s: unknown) => (typeof s === "string" ? s.slice(0, MAX_OUTPUT) : "");

async function viaPiston(lang: Lang, code: string, stdin: string, tl: number): Promise<Outcome> {
  const base = process.env.PISTON_URL!.replace(/\/+$/, "");
  const url = /\/api\/v2$/.test(base) ? `${base}/execute` : /\/execute$/.test(base) ? base : `${base}/api/v2/execute`;
  const started = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      language: lang === "cpp" ? "c++" : "java",
      version: "*",
      files: [{ name: lang === "cpp" ? "main.cpp" : "Main.java", content: code }],
      stdin,
      compile_timeout: 15_000,
      run_timeout: tl,
    }),
    signal: AbortSignal.timeout(tl + 30_000),
  });
  const elapsed = Date.now() - started;
  if (!res.ok) throw new Error(`Piston responded ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = (await res.json()) as {
    compile?: { code: number | null; stdout?: string; stderr?: string; output?: string; status?: string };
    run?: { code: number | null; signal?: string | null; stdout?: string; stderr?: string; status?: string; wall_time?: number; cpu_time?: number; message?: string };
    message?: string;
  };
  if (j.message && !j.run) throw new Error(j.message);
  if (j.compile && j.compile.code !== 0 && j.compile.code !== null)
    return { status: "ce", stdout: "", stderr: clip(j.compile.stderr), timeMs: 0, message: clip(j.compile.stderr || j.compile.output) || "Compilation failed" };
  const run = j.run ?? { code: 1 };
  const timeMs = Math.round(run.wall_time ?? run.cpu_time ?? elapsed);
  const timedOut = run.status === "TO" || (run.signal === "SIGKILL" && timeMs >= tl) || timeMs > tl;
  if (timedOut) return { status: "tle", stdout: clip(run.stdout), stderr: clip(run.stderr), timeMs: Math.max(timeMs, tl) };
  if (run.code !== 0 || run.signal)
    return { status: "re", stdout: clip(run.stdout), stderr: clip(run.stderr), timeMs, message: clip(run.stderr) || run.message || `Exited with ${run.signal ?? `code ${run.code}`}` };
  return { status: "ok", stdout: clip(run.stdout), stderr: clip(run.stderr), timeMs };
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const unb64 = (s: string | null | undefined) => (s ? Buffer.from(s, "base64").toString("utf8") : "");

async function viaJudge0(lang: Lang, code: string, stdin: string, tl: number): Promise<Outcome> {
  const base = process.env.JUDGE0_URL!.replace(/\/+$/, "");
  const headers: Record<string, string> = { "content-type": "application/json" };
  const key = process.env.JUDGE0_KEY;
  if (key) {
    headers["X-Auth-Token"] = key;
    const host = new URL(base).host;
    if (host.endsWith("rapidapi.com")) {
      headers["X-RapidAPI-Key"] = key;
      headers["X-RapidAPI-Host"] = host;
    }
  }
  const languageId = Number(lang === "cpp" ? process.env.JUDGE0_CPP_ID || 54 : process.env.JUDGE0_JAVA_ID || 62);
  const res = await fetch(`${base}/submissions?base64_encoded=true&wait=true`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      language_id: languageId,
      source_code: b64(code),
      stdin: b64(stdin),
      cpu_time_limit: Math.max(0.5, tl / 1000),
      wall_time_limit: Math.max(1, (tl / 1000) * 3),
    }),
    signal: AbortSignal.timeout(tl * 3 + 30_000),
  });
  if (!res.ok) throw new Error(`Judge0 responded ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = (await res.json()) as { stdout?: string; stderr?: string; compile_output?: string; message?: string; time?: string | null; status?: { id: number; description: string } };
  const stdout = clip(unb64(j.stdout));
  const stderr = clip(unb64(j.stderr));
  const timeMs = Math.round(Number(j.time ?? 0) * 1000);
  const id = j.status?.id ?? 13;
  if (id === 6) return { status: "ce", stdout: "", stderr: "", timeMs: 0, message: clip(unb64(j.compile_output)) || "Compilation failed" };
  if (id === 5) return { status: "tle", stdout, stderr, timeMs: Math.max(timeMs, tl) };
  if (id === 3 || id === 4) return timeMs > tl ? { status: "tle", stdout, stderr, timeMs } : { status: "ok", stdout, stderr, timeMs };
  if (id === 1 || id === 2) throw new Error("Judge0 did not finish the submission (is wait=true allowed on this instance?)");
  if (id >= 13) throw new Error(`Judge0 internal error: ${unb64(j.message) || j.status?.description || "unknown"}`);
  return { status: "re", stdout, stderr, timeMs, message: stderr || j.status?.description || "Runtime error" };
}

export async function GET() {
  const p = provider();
  return NextResponse.json({ available: !!p, provider: p }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const p = provider();
  if (!p)
    return NextResponse.json(
      { error: "No judge server is configured. Set PISTON_URL or JUDGE0_URL to run C++ and Java.", available: false },
      { status: 501 },
    );
  let body: { language?: string; code?: unknown; stdin?: unknown; timeLimitMs?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }
  const lang = body.language;
  if (lang !== "cpp" && lang !== "java") return NextResponse.json({ error: "language must be cpp or java" }, { status: 400 });
  if (typeof body.code !== "string" || !body.code.trim()) return NextResponse.json({ error: "code is required" }, { status: 400 });
  if (body.code.length > MAX_CODE) return NextResponse.json({ error: "Code is too long (100 KB max)" }, { status: 413 });
  const stdin = typeof body.stdin === "string" ? body.stdin : "";
  if (stdin.length > MAX_STDIN) return NextResponse.json({ error: "Input is too long (2 MB max)" }, { status: 413 });
  const tl = Math.min(15_000, Math.max(500, Number(body.timeLimitMs) || 2000));
  try {
    const out = p === "piston" ? await viaPiston(lang, body.code, stdin, tl) : await viaJudge0(lang, body.code, stdin, tl);
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: `Judge server error: ${(e as Error).message}` }, { status: 502 });
  }
}
