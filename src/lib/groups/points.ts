import { addDays, dayKey } from "@/lib/dates";
import { solvesFromActivity, refInfo, chronological, type ActivityLike } from "./solved";
import type { MemberStats } from "./types";

/**
 * Group points. Each problem scores once per member, so ticking/unticking cannot farm points:
 * - arena solve: 10 / 20 / 40 by difficulty (Easy / Medium / Hard)
 * - sheet tick: 5 (only while it stays ticked)
 * - daily challenge: 15 (at most one per UTC day)
 */
export const POINTS = { arena: { easy: 10, medium: 20, hard: 40 }, sheetTick: 5, daily: 15 } as const;

export type AwardKind = "sheet_tick" | "arena_solve" | "daily_done";

export interface Award {
  userId: string;
  key: string;
  kind: AwardKind;
  points: number;
  at: string;
}

export function arenaPoints(difficulty?: string): number {
  const d = difficulty?.toLowerCase();
  return d === "hard" ? POINTS.arena.hard : d === "medium" ? POINTS.arena.medium : POINTS.arena.easy;
}

export function awardsFromActivity(events: ActivityLike[], arenaDifficulty: (slug: string) => string | undefined = () => undefined): Award[] {
  const awards: Award[] = [];
  for (const s of solvesFromActivity(events.filter((e) => e.kind === "sheet_tick" || e.kind === "sheet_untick")))
    awards.push({ userId: s.userId, key: s.key, kind: "sheet_tick", points: POINTS.sheetTick, at: s.at! });

  const arenaSeen = new Set<string>();
  const dailySeen = new Set<string>();
  for (const e of chronological(events)) {
    if (e.kind === "arena_solve") {
      const r = refInfo(e.ref);
      if (!r || arenaSeen.has(`${e.userId}|${r.key}`)) continue;
      arenaSeen.add(`${e.userId}|${r.key}`);
      const d = typeof e.meta?.difficulty === "string" ? e.meta.difficulty : e.ref.startsWith("arena:") ? arenaDifficulty(e.ref.slice(6)) : undefined;
      awards.push({ userId: e.userId, key: r.key, kind: "arena_solve", points: arenaPoints(d), at: e.at });
    } else if (e.kind === "daily_done") {
      const day = `${e.userId}|${e.at.slice(0, 10)}`;
      if (dailySeen.has(day)) continue;
      dailySeen.add(day);
      awards.push({ userId: e.userId, key: refInfo(e.ref)?.key ?? e.ref, kind: "daily_done", points: POINTS.daily, at: e.at });
    }
  }
  return awards;
}

/** Monday 00:00 UTC of the week containing `now`. */
export function weekStart(now: Date = new Date()): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

export interface LeaderRow {
  userId: string;
  points: number;
  solves: number;
}

/** Every member appears (0 points included). Ties: more solves first, then input order. */
export function leaderboard(awards: Award[], userIds: string[], sinceIso?: string): LeaderRow[] {
  const rows = new Map(userIds.map((id) => [id, { userId: id, points: 0, solves: 0 }]));
  for (const a of awards) {
    if (sinceIso && a.at < sinceIso) continue;
    const r = rows.get(a.userId);
    if (!r) continue;
    r.points += a.points;
    r.solves++;
  }
  const order = new Map(userIds.map((id, i) => [id, i]));
  return [...rows.values()].sort((a, b) => b.points - a.points || b.solves - a.solves || order.get(a.userId)! - order.get(b.userId)!);
}

/** UTC days with any synced activity (unticks don't count as practice). */
export function activeDays(events: ActivityLike[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.kind === "sheet_untick") continue;
    const set = out.get(e.userId) ?? new Set<string>();
    set.add(e.at.slice(0, 10));
    out.set(e.userId, set);
  }
  return out;
}

/** Counts back from today; a streak stays alive until a full day passes without activity. */
export function currentStreak(days: Set<string>, today: string): number {
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function memberStats(
  events: ActivityLike[],
  userIds: string[],
  now: Date = new Date(),
  arenaDifficulty?: (slug: string) => string | undefined,
): { stats: MemberStats[]; weekStart: string } {
  const awards = awardsFromActivity(events, arenaDifficulty);
  const since = weekStart(now).toISOString();
  const week = new Map(leaderboard(awards, userIds, since).map((r) => [r.userId, r]));
  const all = new Map(leaderboard(awards, userIds).map((r) => [r.userId, r]));
  const days = activeDays(events);
  const last = new Map<string, string>();
  for (const e of events) if (e.kind !== "sheet_untick" && (!last.has(e.userId) || e.at > last.get(e.userId)!)) last.set(e.userId, e.at);
  const today = dayKey(now);
  return {
    weekStart: since,
    stats: userIds.map((id) => ({
      userId: id,
      weekPoints: week.get(id)?.points ?? 0,
      allTimePoints: all.get(id)?.points ?? 0,
      weekSolves: week.get(id)?.solves ?? 0,
      totalSolves: all.get(id)?.solves ?? 0,
      streak: currentStreak(days.get(id) ?? new Set(), today),
      lastActiveAt: last.get(id),
    })),
  };
}
