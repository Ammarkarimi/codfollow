import { cached } from "./http";
import { canonicalTopic } from "./topics";
import { cfCall, fetchCfSolved, problemKey, type CfProblem } from "./platforms/codeforces";

export interface LadderProblem {
  key: string;
  name: string;
  url: string;
  rating: number;
  tags: string[];
  solvedCount: number;
}

interface Problemset {
  problems: CfProblem[];
  problemStatistics: { contestId?: number; index: string; solvedCount: number }[];
}

async function problemset(): Promise<LadderProblem[]> {
  return cached("cf:problemset", 6 * 3600_000, async () => {
    const ps = await cfCall<Problemset>("problemset.problems", {});
    const solvedCount = new Map(ps.problemStatistics.map((s) => [`${s.contestId}${s.index}`, s.solvedCount]));
    return ps.problems
      .filter((p) => p.rating && p.contestId)
      .map((p) => ({
        key: problemKey(p),
        name: p.name,
        url: `https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`,
        rating: p.rating!,
        tags: p.tags,
        solvedCount: solvedCount.get(problemKey(p)) ?? 0,
      }));
  });
}

/**
 * Personalised practice: unsolved, well-tested problems just above the user's level,
 * weighted toward the tags they have solved least.
 */
export async function buildLadder(opts: { handle?: string; rating?: number; count?: number }) {
  const all = await problemset();
  let solved = new Set<string>();
  let rating = opts.rating ?? 1200;
  const tagCounts = new Map<string, number>();
  if (opts.handle) {
    const res = await fetchCfSolved(opts.handle);
    solved = new Set(res.solved.keys());
    for (const p of res.solved.values()) for (const t of p.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    if (opts.rating === undefined) {
      const [info] = await cfCall<{ rating?: number }[]>("user.info", { handles: opts.handle });
      rating = info.rating ?? 1000;
    }
  }
  // Codeforces' rated problems top out at 3500, so keep the ladder inside that range.
  const base = Math.min(3200, Math.max(800, Math.round(rating / 100) * 100));
  const bands = [base, base + 100, base + 200, base + 300];
  const perBand = Math.ceil((opts.count ?? 40) / bands.length);
  const weakness = (tags: string[]) => (tags.length ? Math.min(...tags.map((t) => tagCounts.get(t) ?? 0)) : 999);

  const out: LadderProblem[] = [];
  for (const band of bands) {
    const pool = all
      // Popularity filter avoids broken/obscure problems; hard problems are solved by fewer people.
      .filter((p) => p.rating === band && !solved.has(p.key) && p.solvedCount > (band < 1900 ? 500 : band < 2500 ? 100 : 15) && !p.tags.includes("*special"))
      .sort((a, b) => weakness(a.tags) - weakness(b.tags) || b.solvedCount - a.solvedCount);
    out.push(...pool.slice(0, perBand));
  }
  return {
    rating,
    bands,
    problems: out.map((p) => ({ ...p, tags: [...new Set(p.tags.map(canonicalTopic))] })),
    solvedCount: solved.size,
  };
}
