import type { Client } from "@libsql/client";
import { cached, sleep } from "@/lib/http";
import { fetchCfSolved } from "@/lib/platforms/codeforces";
import { leetcodeGraphql } from "@/lib/platforms/leetcode";
import type { Handles } from "@/lib/types";
import { storedExternalSolves, upsertExternalSolves } from "./repo";
import { cfSolves, lcSolves, type LcAcLike, type Solve } from "./solved";
import type { SourceStatus } from "./types";

/**
 * Auto-detected solves from members' public handles:
 * - Codeforces: the full accepted list (user.status), cached 10 minutes.
 * - LeetCode: the public "recent accepted" list (last 20), cached 10 minutes and stored, so history builds up.
 * Requests run in the background with a time budget: a slow site never blocks a page, it shows as "pending".
 */

const TTL = 10 * 60_000;
const ERROR_TTL = 2 * 60_000;

type Entry<T> = { at: number; value?: T; error?: string };
const memo = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

type Look<T> = { state: "ok"; value: T } | { state: "error"; error: string } | { state: "pending"; promise: Promise<unknown> };

function look<T>(key: string, load: () => Promise<T>): Look<T> {
  const hit = memo.get(key) as Entry<T> | undefined;
  if (hit && hit.error === undefined && Date.now() - hit.at < TTL) return { state: "ok", value: hit.value as T };
  if (hit && hit.error !== undefined && Date.now() - hit.at < ERROR_TTL) return { state: "error", error: hit.error };
  let p = inflight.get(key);
  if (!p) {
    p = load()
      .then((value) => memo.set(key, { at: Date.now(), value }))
      .catch((e: Error) => memo.set(key, { at: Date.now(), error: e.message || "failed" }))
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    if (memo.size > 1000) memo.delete(memo.keys().next().value as string);
  }
  // Stale data beats nothing while a refresh runs.
  if (hit && hit.error === undefined) return { state: "ok", value: hit.value as T };
  return { state: "pending", promise: p };
}

/** Codeforces asks for about one call every two seconds: queue our calls per process. */
let cfQueue: Promise<unknown> = Promise.resolve();
function queuedCf<T>(fn: () => Promise<T>): Promise<T> {
  const run = cfQueue.then(fn, fn);
  cfQueue = run.then(
    () => sleep(500),
    () => sleep(500),
  );
  return run;
}

type Detected = Omit<Solve, "userId">;

async function loadCf(handle: string): Promise<Detected[]> {
  const { submissions } = await queuedCf(() => fetchCfSolved(handle));
  return cfSolves("", submissions).map(({ key, url, title, at, source }) => ({ key, url, title, at, source }));
}

const LC_RECENT_AC = `query recentAc($u: String!, $n: Int!) {
  recentAcSubmissionList(username: $u, limit: $n) { title titleSlug timestamp }
}`;

export async function fetchLcRecentAc(handle: string): Promise<LcAcLike[]> {
  return cached(`lc:recent-ac:${handle.toLowerCase()}`, TTL, async () => {
    const res = await leetcodeGraphql<{ data?: { recentAcSubmissionList: LcAcLike[] | null }; errors?: { message: string }[] }>(LC_RECENT_AC, { u: handle, n: 20 });
    const list = res.data?.recentAcSubmissionList;
    if (!list) throw new Error(res.errors?.[0]?.message?.includes("exist") ? "LeetCode user not found" : "LeetCode returned no data");
    return list;
  });
}

export interface ExternalResult {
  solves: Solve[];
  sources: SourceStatus[];
}

/**
 * Starts (or reuses) every member's lookups, waits up to `budgetMs`, and returns what is ready.
 * LeetCode results come from the database, so solves seen earlier still count after they drop
 * out of the last-20 list.
 */
export async function externalSolves(db: Client, members: { id: string; handles: Handles }[], budgetMs = 6000): Promise<ExternalResult> {
  const jobs: { userId: string; source: "codeforces" | "leetcode"; handle: string; get: () => Look<Detected[] | number> }[] = [];
  for (const m of members) {
    const cf = m.handles.codeforces;
    if (cf) jobs.push({ userId: m.id, source: "codeforces", handle: cf, get: () => look(`cf:${cf.toLowerCase()}`, () => loadCf(cf)) });
    const lc = m.handles.leetcode;
    if (lc)
      jobs.push({
        userId: m.id,
        source: "leetcode",
        handle: lc,
        get: () =>
          look(`lc:${m.id}:${lc.toLowerCase()}`, async () => {
            const solves = lcSolves(m.id, await fetchLcRecentAc(lc));
            await upsertExternalSolves(db, m.id, "leetcode", lc, solves);
            return solves.length;
          }),
      });
  }
  const pending = jobs.map((j) => j.get()).flatMap((l) => (l.state === "pending" ? [l.promise] : []));
  if (pending.length) await Promise.race([Promise.allSettled(pending), sleep(budgetMs)]);

  const solves: Solve[] = [];
  const sources: SourceStatus[] = [];
  for (const j of jobs) {
    const l = j.get();
    const base = { userId: j.userId, source: j.source, handle: j.handle };
    if (l.state === "error") sources.push({ ...base, state: "error", error: l.error });
    else if (l.state === "pending") sources.push({ ...base, state: "pending" });
    else if (j.source === "codeforces") {
      const list = l.value as Detected[];
      for (const x of list) solves.push({ ...x, userId: j.userId });
      sources.push({ ...base, state: "ok", count: list.length });
    } else sources.push({ ...base, state: "ok", count: l.value as number });
  }
  const stored = await storedExternalSolves(db, members, "leetcode");
  solves.push(...stored);
  // Report the stored total for LeetCode: it is what the matrix actually uses.
  for (const src of sources)
    if (src.source === "leetcode" && src.state === "ok") src.count = stored.filter((x) => x.userId === src.userId).length;
  return { solves, sources };
}
