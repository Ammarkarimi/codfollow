import { addDays, mergeCalendars, todayKey } from "./dates";
import { PLATFORM_BY_ID, PLATFORMS } from "./platforms/meta";
import { nextTier, ratingStrength } from "./ratings";
import { canonicalTopic, CORE_TOPICS } from "./topics";
import type { ContestEntry, PlatformId, PlatformStats } from "./types";

export interface Streaks {
  current: number;
  max: number;
  activeDays: number;
  totalSubmissions: number;
  last7: number;
  last30: number;
  last365: number;
}

export function computeStreaks(calendar: Record<string, number>, today = todayKey()): Streaks {
  const days = Object.keys(calendar).filter((k) => calendar[k] > 0).sort();
  let max = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    max = Math.max(max, run);
    prev = d;
  }
  // A streak is still alive if the last active day is today or yesterday.
  let current = 0;
  let cursor = calendar[today] ? today : addDays(today, -1);
  while (calendar[cursor] > 0) {
    current++;
    cursor = addDays(cursor, -1);
  }
  const since = (n: number) => {
    const from = addDays(today, -(n - 1));
    return days.filter((d) => d >= from && d <= today).length;
  };
  return {
    current,
    max,
    activeDays: days.length,
    totalSubmissions: days.reduce((s, d) => s + calendar[d], 0),
    last7: since(7),
    last30: since(30),
    last365: since(365),
  };
}

export interface ScorePart {
  key: "solving" | "contests" | "consistency" | "development";
  label: string;
  value: number;
  max: number;
  explain: string;
}

export interface Insight {
  kind: "focus" | "tier" | "streak" | "momentum" | "info";
  title: string;
  detail: string;
}

export interface Aggregate {
  platforms: PlatformStats[];
  totalSolved: number;
  solvedByPlatform: { platform: PlatformId; solved: number }[];
  difficulty: { easy: number; medium: number; hard: number };
  calendar: Record<string, number>;
  devCalendar: Record<string, number>;
  streaks: Streaks;
  contests: ContestEntry[];
  contestsByPlatform: { platform: PlatformId; count: number }[];
  ratings: { platform: PlatformId; current: number; max: number; title?: string; strength: number }[];
  topics: { name: string; count: number }[];
  coverage: { topic: string; solved: number; target: number; pct: number }[];
  score: { total: number; max: number; parts: ScorePart[] };
  insights: Insight[];
  identity: { name?: string; avatar?: string };
  generatedAt: string;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Difficulty-weighted solved count: an easy counts 1, a medium 2, a hard 3. */
function weightedSolved(p: PlatformStats): number {
  if (p.difficulty) {
    const { easy, medium, hard } = p.difficulty;
    const typed = easy + medium + hard;
    return easy + 2 * medium + 3 * hard + Math.max(0, p.solved - typed) * 1.5;
  }
  if (p.problemRatings) {
    let w = 0;
    for (const [r, n] of Object.entries(p.problemRatings)) {
      const rating = Number(r);
      w += n * (Number.isNaN(rating) ? 1.5 : rating < 1200 ? 1 : rating < 1800 ? 2 : 3);
    }
    return w;
  }
  return p.solved * 1.5;
}

export function aggregate(platforms: PlatformStats[], today = todayKey()): Aggregate {
  const ok = platforms.filter((p) => p.ok);
  const coding = ok.filter((p) => PLATFORM_BY_ID[p.platform].kind !== "dev");
  const dev = ok.filter((p) => PLATFORM_BY_ID[p.platform].kind === "dev");

  const calendar = mergeCalendars(...coding.map((p) => p.calendar));
  const devCalendar = mergeCalendars(...dev.map((p) => p.calendar));
  const streaks = computeStreaks(calendar, today);

  const difficulty = { easy: 0, medium: 0, hard: 0 };
  for (const p of coding) {
    if (!p.difficulty) continue;
    difficulty.easy += p.difficulty.easy;
    difficulty.medium += p.difficulty.medium;
    difficulty.hard += p.difficulty.hard;
  }

  const topicMap = new Map<string, number>();
  for (const p of coding)
    for (const [t, n] of Object.entries(p.topics)) {
      // HackerRank "topics" are skill badges (Problem Solving, SQL), not algorithm tags.
      if (p.platform === "hackerrank") continue;
      const c = canonicalTopic(t);
      topicMap.set(c, (topicMap.get(c) ?? 0) + n);
    }
  const topics = [...topicMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  const coverage = CORE_TOPICS.map(({ topic, target }) => {
    const solved = topicMap.get(topic) ?? 0;
    return { topic, solved, target, pct: clamp01(solved / target) };
  });

  const contests = ok.flatMap((p) => p.contests).sort((a, b) => a.date.localeCompare(b.date));
  const ratings = ok
    .filter((p) => p.rating)
    .map((p) => ({
      platform: p.platform,
      current: p.rating!.current,
      max: p.rating!.max,
      title: p.rating!.title,
      strength: ratingStrength(p.platform, p.rating!.current),
    }));

  // ---- CodScore: every part and its formula is shown to the user. ----
  const weighted = coding.reduce((s, p) => s + weightedSolved(p), 0);
  const solvingPts = 400 * clamp01(Math.log10(1 + weighted) / Math.log10(1 + 4000));
  const strengths = ratings.map((r) => r.strength).sort((a, b) => b - a);
  const blend = (strengths[0] ?? 0) * 0.75 + (strengths[1] ?? 0) * 0.25;
  const contestPts = 300 * blend + 50 * clamp01(contests.length / 50);
  const consistencyPts = 150 * clamp01(streaks.last365 / 250);
  const gh = dev.find((p) => p.platform === "github");
  const contrib = Number(gh?.extras?.contributionsLastYear ?? 0);
  const stars = Number(gh?.extras?.stars ?? 0);
  const devPts = gh ? 60 * clamp01(contrib / 500) + 40 * clamp01(Math.log10(1 + stars) / 3) : 0;

  const parts: ScorePart[] = [
    { key: "solving", label: "Problem solving", value: solvingPts, max: 400, explain: `log-scaled difficulty-weighted solves (easy×1, medium×2, hard×3): ${Math.round(weighted).toLocaleString("en-US")} of 4,000 for full marks` },
    { key: "contests", label: "Contest strength", value: contestPts, max: 350, explain: `best rating (75%) + second best (25%) normalised to each site's title thresholds, plus up to 50 for ${contests.length}/50 rated contests` },
    { key: "consistency", label: "Consistency", value: consistencyPts, max: 150, explain: `${streaks.last365} active days in the last year; 250 for full marks` },
    { key: "development", label: "Development", value: devPts, max: 100, explain: gh ? `${contrib.toLocaleString("en-US")} GitHub contributions (500 for full marks) and ${stars} stars (1,000 for full marks)` : "connect GitHub to score this part" },
  ];
  const total = parts.reduce((s, p) => s + p.value, 0);

  // ---- Insights: concrete next steps rather than just numbers. ----
  const insights: Insight[] = [];
  const weakest = [...coverage].filter((c) => c.pct < 1).sort((a, b) => a.pct - b.pct || b.target - a.target).slice(0, 3);
  if (coding.some((p) => Object.keys(p.topics).length > 0) && weakest.length)
    insights.push({
      kind: "focus",
      title: `Focus next: ${weakest.map((w) => w.topic).join(", ")}`,
      detail: weakest.map((w) => `${w.topic} ${w.solved}/${w.target}`).join(" · "),
    });
  for (const r of ratings) {
    const t = nextTier(r.platform, r.current);
    if (t) insights.push({ kind: "tier", title: `+${t.gap} on ${PLATFORM_BY_ID[r.platform].name} to reach ${t.title}`, detail: `current ${r.current}, peak ${r.max}` });
  }
  if (streaks.current > 0 && !calendar[today])
    insights.push({ kind: "streak", title: `Your ${streaks.current}-day streak ends tonight (UTC)`, detail: "One accepted submission anywhere keeps it alive." });
  const prev30 = Object.entries(calendar).filter(([d]) => d >= addDays(today, -59) && d < addDays(today, -29)).length;
  if (streaks.last30 || prev30)
    insights.push({
      kind: "momentum",
      title: streaks.last30 >= prev30 ? `Momentum up: ${streaks.last30} active days in the last 30` : `Momentum down: ${streaks.last30} active days vs ${prev30} the month before`,
      detail: `${streaks.last7} active days this week`,
    });

  const ident = ok.find((p) => p.platform === "github") ?? ok.find((p) => p.avatar) ?? ok[0];
  return {
    platforms,
    totalSolved: coding.reduce((s, p) => s + p.solved, 0),
    solvedByPlatform: PLATFORMS.filter((m) => m.kind !== "dev")
      .map((m) => ({ platform: m.id, solved: coding.find((p) => p.platform === m.id)?.solved ?? 0 }))
      .filter((x) => x.solved > 0),
    difficulty,
    calendar,
    devCalendar,
    streaks,
    contests,
    contestsByPlatform: PLATFORMS.map((m) => ({ platform: m.id, count: contests.filter((c) => c.platform === m.id).length })).filter((x) => x.count > 0),
    ratings,
    topics,
    coverage,
    score: { total: Math.round(total), max: 1000, parts: parts.map((p) => ({ ...p, value: Math.round(p.value) })) },
    insights,
    identity: { name: ident?.displayName, avatar: ident?.avatar },
    generatedAt: new Date().toISOString(),
  };
}
