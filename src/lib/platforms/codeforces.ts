import { dayKeyFromEpochSeconds } from "../dates";
import { cached, getJson, sleep } from "../http";
import type { PlatformStats } from "../types";
import { PLATFORM_BY_ID } from "./meta";

const API = "https://codeforces.com/api";

interface CfEnvelope<T> {
  status: "OK" | "FAILED";
  comment?: string;
  result: T;
}

export interface CfProblem {
  contestId?: number;
  index: string;
  name: string;
  rating?: number;
  tags: string[];
}

interface CfSubmission {
  creationTimeSeconds: number;
  verdict?: string;
  problem: CfProblem;
}

/** Codeforces allows roughly one call per two seconds; retry politely when it says so. */
export async function cfCall<T>(method: string, params: Record<string, string | number>): Promise<T> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await getJson<CfEnvelope<T>>(`${API}/${method}?${qs}`, { timeoutMs: 20000 });
      if (res.status === "OK") return res.result;
      if (res.comment?.includes("not found")) throw new Error("Codeforces user not found");
      if (!res.comment?.toLowerCase().includes("limit")) throw new Error(res.comment ?? "Codeforces error");
    } catch (e) {
      const msg = (e as Error).message;
      // Codeforces answers 400 for unknown handles.
      if (msg.includes("not found") || msg.startsWith("400")) throw new Error("Codeforces user not found");
      if (attempt === 2) throw e;
    }
    await sleep(1200 * (attempt + 1));
  }
  throw new Error("Codeforces rate limit");
}

const titleCase = (s?: string) => s?.replace(/\b\w/g, (c) => c.toUpperCase());

export const problemKey = (p: CfProblem) => `${p.contestId ?? "gym"}${p.index}`;

/** Accepted problem keys for a handle — shared by the profile adapter and the practice ladder. */
export async function fetchCfSolved(handle: string): Promise<{ submissions: CfSubmission[]; solved: Map<string, CfProblem> }> {
  return cached(`cf:status:${handle.toLowerCase()}`, 10 * 60_000, async () => {
    const submissions = await cfCall<CfSubmission[]>("user.status", { handle, from: 1, count: 10000 });
    const solved = new Map<string, CfProblem>();
    for (const s of submissions) if (s.verdict === "OK") solved.set(problemKey(s.problem), s.problem);
    return { submissions, solved };
  });
}

export async function fetchCodeforces(handle: string): Promise<PlatformStats> {
  const [info] = await cfCall<
    { handle: string; rating?: number; maxRating?: number; rank?: string; maxRank?: string; titlePhoto?: string; firstName?: string; lastName?: string; contribution?: number; friendOfCount?: number }[]
  >("user.info", { handles: handle });
  await sleep(250);
  const ratingHistory = await cfCall<{ contestName: string; rank: number; newRating: number; ratingUpdateTimeSeconds: number }[]>(
    "user.rating",
    { handle: info.handle },
  );
  await sleep(250);
  const { submissions, solved } = await fetchCfSolved(info.handle);

  const calendar: Record<string, number> = {};
  for (const s of submissions) {
    const k = dayKeyFromEpochSeconds(s.creationTimeSeconds);
    calendar[k] = (calendar[k] ?? 0) + 1;
  }
  const topics: Record<string, number> = {};
  const problemRatings: Record<string, number> = {};
  for (const p of solved.values()) {
    for (const t of p.tags) topics[t] = (topics[t] ?? 0) + 1;
    const r = p.rating ? String(p.rating) : "unrated";
    problemRatings[r] = (problemRatings[r] ?? 0) + 1;
  }

  const name = [info.firstName, info.lastName].filter(Boolean).join(" ");
  return {
    platform: "codeforces",
    handle: info.handle,
    profileUrl: PLATFORM_BY_ID.codeforces.profileUrl(info.handle),
    ok: true,
    displayName: name || info.handle,
    avatar: info.titlePhoto,
    solved: solved.size,
    rating: info.rating !== undefined
      ? { current: info.rating, max: info.maxRating ?? info.rating, title: titleCase(info.rank) }
      : undefined,
    contests: ratingHistory.map((r) => ({
      platform: "codeforces",
      name: r.contestName,
      date: new Date(r.ratingUpdateTimeSeconds * 1000).toISOString(),
      rating: r.newRating,
      rank: r.rank,
    })),
    calendar,
    topics,
    problemRatings,
    badges: info.maxRank ? [{ name: `Peak: ${titleCase(info.maxRank)}`, detail: `max rating ${info.maxRating}` }] : [],
    extras: { contribution: info.contribution ?? 0, friendOf: info.friendOfCount ?? 0 },
    fetchedAt: new Date().toISOString(),
  };
}
