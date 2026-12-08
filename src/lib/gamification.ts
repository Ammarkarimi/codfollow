/**
 * XP, levels, practice streaks, achievements and weekly goals, all derived from the local
 * activity log (src/lib/activity.ts). Pure functions: no storage, no clock unless injected,
 * so the same rules run on /today, /review, the achievement toast and in tests.
 *
 * Days are the user's local calendar days. Pass `tzOffset` (minutes east of UTC, e.g. 330 for
 * India, -480 for California in winter) to pin a zone; leave it out to use the runtime's own
 * zone, which follows daylight-saving changes event by event.
 */
import type { ActivityEvent, ActivityKind } from "./activity";
import { ARENA_PROBLEMS } from "./arena/catalog";
import { addDays } from "./dates";

export type Difficulty = "Easy" | "Medium" | "Hard";

export interface TimeOpts {
  now?: Date;
  /** Minutes east of UTC. Undefined = the runtime's local zone. */
  tzOffset?: number;
}

/** sheetId -> sections, each a list of problem refs (URLs as stored in the sheet). */
export type SectionMap = Record<string, { name: string; refs: string[] }[]>;

export interface EngineOpts extends TimeOpts {
  sections?: SectionMap;
  /** Resolve a problem's difficulty when the event doesn't carry meta.difficulty. Defaults to the arena catalog. */
  difficultyOf?: (ref: string) => Difficulty | undefined;
}

/* ------------------------------------------------------------------ */
/* Time                                                                */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");

export interface LocalTime {
  day: string; // YYYY-MM-DD
  hour: number; // 0-23
  dow: number; // 0 = Sunday
}

export function localTime(d: Date, tzOffset?: number): LocalTime {
  if (tzOffset === undefined) {
    return { day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hour: d.getHours(), dow: d.getDay() };
  }
  const s = new Date(d.getTime() + tzOffset * 60_000);
  return { day: s.toISOString().slice(0, 10), hour: s.getUTCHours(), dow: s.getUTCDay() };
}

export const localDayKey = (d: Date | string, tzOffset?: number) => localTime(typeof d === "string" ? new Date(d) : d, tzOffset).day;

/** Whole days from a to b (b - a) for YYYY-MM-DD keys. */
export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400_000);
}

const dowOfKey = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay();

/* ------------------------------------------------------------------ */
/* Normalisation                                                       */
/* ------------------------------------------------------------------ */

/** Same problem, same key: case, trailing slashes, www. and http/https don't matter. */
export function normRef(ref: string): string {
  return ref
    .trim()
    .toLowerCase()
    .replace(/^http:\/\//, "https://")
    .replace("://www.", "://")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
}

export function normDifficulty(v: unknown): Difficulty | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim().toLowerCase();
  if (s === "easy" || s === "basic" || s === "school") return "Easy";
  if (s === "medium") return "Medium";
  if (s === "hard") return "Hard";
  return undefined;
}

export type ArenaLanguage = "python" | "javascript" | "other";

export function normLanguage(v: unknown): ArenaLanguage | undefined {
  if (typeof v !== "string" || !v.trim()) return undefined;
  const s = v.trim().toLowerCase();
  if (/^(py|python)\d*$/.test(s) || s.startsWith("python")) return "python";
  if (s === "js" || s === "javascript" || s === "node" || s === "nodejs" || s.startsWith("javascript")) return "javascript";
  return "other";
}

let arenaIndexCache: { src: unknown; map: Map<string, { difficulty: Difficulty; tags: string[] }> } | null = null;
function arenaIndex() {
  if (arenaIndexCache?.src !== ARENA_PROBLEMS || arenaIndexCache.map.size !== ARENA_PROBLEMS.length)
    arenaIndexCache = { src: ARENA_PROBLEMS, map: new Map(ARENA_PROBLEMS.map((p) => [`arena:${p.slug.toLowerCase()}`, p])) };
  return arenaIndexCache.map;
}
const arenaDifficulty = (ref: string): Difficulty | undefined => arenaIndex().get(normRef(ref))?.difficulty;
const arenaTags = (ref: string): string[] => arenaIndex().get(normRef(ref))?.tags ?? [];

/* ------------------------------------------------------------------ */
/* XP rules                                                            */
/* ------------------------------------------------------------------ */

export const XP = {
  arena: { Easy: 10, Medium: 20, Hard: 40 } as Record<Difficulty, number>,
  sheetTick: 5,
  review: 3,
  dailyDone: 15,
  mock: 30,
  trackerAdd: 1,
} as const;

/** Shown verbatim in the UI so the rules are never hidden. */
export const XP_RULES: { label: string; xp: string; note: string }[] = [
  { label: "Arena problem accepted", xp: "10 / 20 / 40", note: "Easy / Medium / Hard, once per problem" },
  { label: "Problem ticked in a sheet", xp: "5", note: "once per problem; unticking takes it back" },
  { label: "Daily challenge done", xp: "+15", note: "once per day" },
  { label: "Spaced-repetition review", xp: "3", note: "once per problem per day" },
  { label: "Mock interview finished", xp: "30", note: "each" },
  { label: "Problem added to the tracker", xp: "1", note: "once per problem" },
];

/** Kinds that count as practising for the streak (adding to the tracker or unticking doesn't). */
export const PRACTICE_KINDS: ReadonlySet<ActivityKind> = new Set<ActivityKind>([
  "sheet_tick",
  "arena_solve",
  "arena_attempt",
  "review",
  "daily_done",
  "mock_done",
]);

const SOLVE_KINDS: ReadonlySet<ActivityKind> = new Set<ActivityKind>(["sheet_tick", "arena_solve", "daily_done"]);

export interface XpEntry {
  eventId: string;
  at: string;
  day: string;
  kind: ActivityKind;
  ref: string;
  title: string;
  xp: number;
}

export interface SolveEntry {
  ref: string; // normalised
  rawRef: string;
  at: string;
  day: string;
  kind: ActivityKind;
  title: string;
  difficulty?: Difficulty;
  sheetId?: string;
  tags: string[];
}

/* ------------------------------------------------------------------ */
/* Levels                                                              */
/* ------------------------------------------------------------------ */

/** A gentle curve: each level needs 50 XP more than the last (50, 100, 150, …). */
export const xpForLevel = (level: number) => 25 * level * (level - 1);

export const LEVEL_TITLES: { level: number; title: string }[] = [
  { level: 1, title: "First steps" },
  { level: 3, title: "Apprentice" },
  { level: 5, title: "Problem solver" },
  { level: 8, title: "Pattern spotter" },
  { level: 12, title: "Algorithm crafter" },
  { level: 17, title: "Seasoned solver" },
  { level: 23, title: "Code artisan" },
  { level: 30, title: "Grandmaster of practice" },
  { level: 40, title: "Legend" },
];

export interface LevelInfo {
  level: number;
  title: string;
  xp: number;
  /** XP at which the current level started and the next one begins. */
  floor: number;
  next: number;
  into: number;
  needed: number;
  progress: number; // 0..1
  nextTitle: { level: number; title: string } | null;
}

export const titleForLevel = (level: number) => [...LEVEL_TITLES].reverse().find((t) => level >= t.level)!.title;

export function levelFromXp(xp: number): LevelInfo {
  const total = Math.max(0, Math.floor(xp));
  let level = 1;
  while (xpForLevel(level + 1) <= total) level++;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    level,
    title: titleForLevel(level),
    xp: total,
    floor,
    next,
    into: total - floor,
    needed: next - total,
    progress: (total - floor) / (next - floor),
    nextTitle: LEVEL_TITLES.find((t) => t.level > level) ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Streaks                                                             */
/* ------------------------------------------------------------------ */

/** One missed day per this many days is covered automatically as a rest day. */
export const REST_EVERY = 7;

export interface StreakInfo {
  today: string;
  /** Practice days in the current run. Rest days keep it alive but don't add to it. */
  current: number;
  longest: number;
  todayDone: boolean;
  lastActive: string | null;
  /** Rest days used in the current run, and in all history. */
  restDays: string[];
  allRestDays: string[];
  /** If today ends without practice, would a rest day cover it? */
  restAvailable: boolean;
  /** When the next rest day becomes available, if one isn't now. */
  restAvailableOn: string | null;
  /** Streak value at the end of each practice day (used for achievements). */
  timeline: Record<string, number>;
}

/**
 * Practice streak over local day keys. A missed day is covered as a rest day when the run
 * has started and no rest day was used in the previous 7 days; two missed days in a row,
 * or a second miss within 7 days, ends the run. Today never breaks a streak: it's still today.
 */
export function computeStreak(activeDays: Iterable<string>, today: string): StreakInfo {
  const active = new Set([...activeDays].filter((d) => d <= today));
  const sorted = [...active].sort();
  const timeline: Record<string, number> = {};
  let streak = 0;
  let longest = 0;
  let lastRest: string | null = null;
  let runRest: string[] = [];
  const allRest: string[] = [];
  if (sorted.length) {
    for (let d = sorted[0]; d <= today; d = addDays(d, 1)) {
      if (active.has(d)) {
        streak++;
        longest = Math.max(longest, streak);
        timeline[d] = streak;
      } else if (d === today) {
        // Still time to practise today.
      } else if (streak > 0 && (lastRest === null || dayDiff(lastRest, d) >= REST_EVERY)) {
        lastRest = d;
        runRest.push(d);
        allRest.push(d);
      } else {
        streak = 0;
        lastRest = null;
        runRest = [];
      }
    }
  }
  const restAvailable = lastRest === null || dayDiff(lastRest, today) >= REST_EVERY;
  return {
    today,
    current: streak,
    longest,
    todayDone: active.has(today),
    lastActive: sorted.at(-1) ?? null,
    restDays: runRest,
    allRestDays: allRest,
    restAvailable,
    restAvailableOn: restAvailable || !lastRest ? null : addDays(lastRest, REST_EVERY),
    timeline,
  };
}

/* ------------------------------------------------------------------ */
/* Achievements                                                        */
/* ------------------------------------------------------------------ */

export type AchievementGroup = "solve" | "streak" | "volume" | "skill" | "review" | "habit";

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  howTo: string;
  group: AchievementGroup;
  target?: number;
}

export interface Achievement extends AchievementDef {
  unlockedAt: string | null;
  progress?: { value: number; target: number };
  detail?: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first-solve", name: "First solve", description: "Solved your first problem.", howTo: "Tick a problem in any sheet, pass an arena problem or finish a daily challenge.", group: "solve", target: 1 },
  { id: "streak-3", name: "Warming up", description: "Practised 3 days in a row.", howTo: "Practise on 3 days in a row. One rest day per week is covered automatically.", group: "streak", target: 3 },
  { id: "streak-7", name: "One week strong", description: "Reached a 7-day practice streak.", howTo: "Keep a practice streak going for 7 practice days.", group: "streak", target: 7 },
  { id: "streak-30", name: "Monthly habit", description: "Reached a 30-day practice streak.", howTo: "Keep a practice streak going for 30 practice days.", group: "streak", target: 30 },
  { id: "streak-100", name: "Century streak", description: "Reached a 100-day practice streak.", howTo: "Keep a practice streak going for 100 practice days.", group: "streak", target: 100 },
  { id: "solved-10", name: "Ten down", description: "Solved 10 different problems.", howTo: "Solve 10 different problems across sheets, the arena and daily challenges.", group: "volume", target: 10 },
  { id: "solved-50", name: "Half century", description: "Solved 50 different problems.", howTo: "Solve 50 different problems.", group: "volume", target: 50 },
  { id: "solved-100", name: "Triple digits", description: "Solved 100 different problems.", howTo: "Solve 100 different problems.", group: "volume", target: 100 },
  { id: "solved-250", name: "Quarter thousand", description: "Solved 250 different problems.", howTo: "Solve 250 different problems.", group: "volume", target: 250 },
  { id: "solved-500", name: "Five hundred club", description: "Solved 500 different problems.", howTo: "Solve 500 different problems.", group: "volume", target: 500 },
  { id: "first-hard", name: "Into the deep end", description: "Solved your first Hard problem.", howTo: "Solve a problem marked Hard, in the arena, a sheet or a daily challenge.", group: "skill", target: 1 },
  { id: "arena-python", name: "Pythonista", description: "First accepted arena solution in Python.", howTo: "Pass all tests on any arena problem using Python.", group: "skill", target: 1 },
  { id: "arena-javascript", name: "Script runner", description: "First accepted arena solution in JavaScript.", howTo: "Pass all tests on any arena problem using JavaScript.", group: "skill", target: 1 },
  { id: "first-mock", name: "Interview ready", description: "Finished your first mock interview.", howTo: "Complete a mock interview from start to finish.", group: "skill", target: 1 },
  { id: "reviews-10", name: "Spaced out", description: "Did 10 spaced-repetition reviews.", howTo: "Grade 10 reviews in the revision tracker.", group: "review", target: 10 },
  { id: "reviews-100", name: "Memory palace", description: "Did 100 spaced-repetition reviews.", howTo: "Grade 100 reviews in the revision tracker.", group: "review", target: 100 },
  { id: "section-complete", name: "Section cleared", description: "Completed every problem in a sheet section.", howTo: "Tick all the problems in any one section of a sheet.", group: "solve", target: 1 },
  { id: "night-owl", name: "Night owl", description: "Solved a problem after midnight.", howTo: "Solve a problem between midnight and 5 am, your time. (Sleep matters too.)", group: "habit", target: 1 },
  { id: "early-bird", name: "Early bird", description: "Solved a problem before 8 am.", howTo: "Solve a problem between 5 am and 8 am, your time.", group: "habit", target: 1 },
  { id: "weekend-warrior", name: "Weekend warrior", description: "Practised on both days of a weekend.", howTo: "Practise on a Saturday and the Sunday right after it.", group: "habit", target: 2 },
  { id: "daily-5", name: "Daily devotee", description: "Did the daily challenge 5 days in a row.", howTo: "Mark the daily challenge done on 5 days in a row.", group: "habit", target: 5 },
  { id: "comeback", name: "Welcome back", description: "Came back after a break of two weeks or more.", howTo: "Return after 14 or more days away. Breaks are part of learning.", group: "habit", target: 1 },
];

/* ------------------------------------------------------------------ */
/* The replay engine                                                   */
/* ------------------------------------------------------------------ */

export interface DayStat {
  practice: number;
  solves: number;
  xp: number;
}

export interface Engagement {
  today: string;
  xp: { total: number; ledger: XpEntry[]; byKind: Partial<Record<ActivityKind, number>> };
  level: LevelInfo;
  streak: StreakInfo;
  achievements: Achievement[];
  /** Distinct problems currently counted as solved, with when they were first solved. */
  solves: SolveEntry[];
  days: Record<string, DayStat>;
  /** Number of graded reviews (one per problem per day). */
  reviews: number;
  /** Days with a daily_done event. */
  dailyDays: string[];
}

interface Holder {
  tokens: Set<string>; // "sheet:<id>", "arena", "daily"
  sheets: Set<string>; // sheet ids currently holding a tick
  solve?: SolveEntry;
  sheetXp?: { entry: XpEntry; cancelled: boolean };
}

const metaStr = (e: ActivityEvent, k: string) => {
  const v = e.meta?.[k];
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined;
};

function tagsFromMeta(e: ActivityEvent): string[] {
  const t = metaStr(e, "tags");
  return t ? t.split(",").map((s) => s.trim()).filter(Boolean) : [];
}

function sortedEvents(events: ActivityEvent[]) {
  return events
    .map((e, i) => ({ e, i, t: Date.parse(e.at) }))
    .filter((x) => Number.isFinite(x.t) && x.e && typeof x.e.kind === "string")
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map((x) => x.e);
}

export function computeEngagement(events: ActivityEvent[], opts: EngineOpts = {}): Engagement {
  const tz = opts.tzOffset;
  const now = opts.now ?? new Date();
  const today = localTime(now, tz).day;
  const difficultyOf = opts.difficultyOf ?? arenaDifficulty;

  const ledger: { entry: XpEntry; cancelled: boolean }[] = [];
  const holders = new Map<string, Holder>();
  const arenaXp = new Set<string>();
  const trackerXp = new Set<string>();
  const reviewKeys = new Set<string>();
  const dailyXpDays = new Set<string>();
  const dailyDays = new Set<string>();
  const practiceFirstAt = new Map<string, string>();
  const anyDayFirstAt = new Map<string, string>();
  const days: Record<string, DayStat> = {};
  const unlocked = new Map<string, { at: string; detail?: string }>();
  let held = 0;
  let maxHeld = 0;
  let reviews = 0;
  let mocks = 0;

  const unlock = (id: string, at: string, detail?: string) => {
    if (!unlocked.has(id)) unlocked.set(id, { at, detail });
  };
  const stat = (day: string) => (days[day] ??= { practice: 0, solves: 0, xp: 0 });
  const award = (e: ActivityEvent, day: string, xp: number) => {
    const item = { entry: { eventId: e.id, at: e.at, day, kind: e.kind, ref: e.ref, title: e.title, xp }, cancelled: false };
    ledger.push(item);
    return item;
  };

  // Section index: sheetId -> normalised ref -> section indexes containing it.
  const sectionIndex = new Map<string, { secs: { name: string; refs: string[] }[]; byRef: Map<string, number[]> }>();
  for (const [sheetId, secs] of Object.entries(opts.sections ?? {})) {
    const norm = secs.map((s) => ({ name: s.name, refs: [...new Set(s.refs.map(normRef))] }));
    const byRef = new Map<string, number[]>();
    norm.forEach((s, i) => s.refs.forEach((r) => byRef.set(r, [...(byRef.get(r) ?? []), i])));
    sectionIndex.set(sheetId, { secs: norm, byRef });
  }
  const sheetTicks = new Map<string, Set<string>>(); // sheetId -> refs ticked there

  const holderFor = (ref: string) => {
    let h = holders.get(ref);
    if (!h) holders.set(ref, (h = { tokens: new Set(), sheets: new Set() }));
    return h;
  };

  const addToken = (e: ActivityEvent, ref: string, token: string, local: LocalTime, difficulty?: Difficulty, sheetId?: string) => {
    const h = holderFor(ref);
    const wasHeld = h.tokens.size > 0;
    h.tokens.add(token);
    if (!wasHeld) {
      held++;
      maxHeld = Math.max(maxHeld, held);
      const tags = [...new Set([...tagsFromMeta(e), ...(ref.startsWith("arena:") ? arenaTags(ref) : [])])];
      h.solve = { ref, rawRef: e.ref, at: e.at, day: local.day, kind: e.kind, title: e.title, difficulty, sheetId, tags };
    } else if (h.solve && !h.solve.difficulty && difficulty) {
      h.solve.difficulty = difficulty;
    }
    return !wasHeld;
  };

  const removeToken = (ref: string, token: string) => {
    const h = holders.get(ref);
    if (!h || !h.tokens.delete(token)) return;
    if (h.tokens.size === 0) {
      held--;
      h.solve = undefined;
    }
  };

  for (const e of sortedEvents(events)) {
    const local = localTime(new Date(e.at), tz);
    const day = local.day;
    const ref = normRef(e.ref ?? "");
    if (!anyDayFirstAt.has(day)) anyDayFirstAt.set(day, e.at);
    if (PRACTICE_KINDS.has(e.kind)) {
      if (!practiceFirstAt.has(day)) practiceFirstAt.set(day, e.at);
      stat(day).practice++;
    }
    const difficulty = SOLVE_KINDS.has(e.kind)
      ? normDifficulty(e.meta?.difficulty) ?? difficultyOf(e.ref ?? "") ?? (ref.startsWith("arena:") ? arenaDifficulty(ref) : undefined)
      : undefined;

    switch (e.kind) {
      case "sheet_tick": {
        const sheetId = metaStr(e, "sheetId") ?? "";
        const h = holderFor(ref);
        const hadSheet = h.sheets.size > 0;
        h.sheets.add(sheetId);
        addToken(e, ref, `sheet:${sheetId}`, local, difficulty, sheetId || undefined);
        if (!hadSheet) h.sheetXp = award(e, day, XP.sheetTick);
        if (sheetId) {
          const set = sheetTicks.get(sheetId) ?? new Set<string>();
          set.add(ref);
          sheetTicks.set(sheetId, set);
          const idx = sectionIndex.get(sheetId);
          for (const si of idx?.byRef.get(ref) ?? []) {
            const sec = idx!.secs[si];
            if (sec.refs.length && sec.refs.every((r) => set.has(r))) unlock("section-complete", e.at, sec.name);
          }
        }
        break;
      }
      case "sheet_untick": {
        const sheetId = metaStr(e, "sheetId") ?? "";
        const h = holders.get(ref);
        if (!h) break;
        const drop = h.sheets.has(sheetId) ? [sheetId] : sheetId ? [] : [...h.sheets];
        for (const s of drop) {
          h.sheets.delete(s);
          removeToken(ref, `sheet:${s}`);
          sheetTicks.get(s)?.delete(ref);
        }
        if (h.sheets.size === 0 && h.sheetXp) {
          h.sheetXp.cancelled = true;
          h.sheetXp = undefined;
        }
        break;
      }
      case "arena_solve": {
        addToken(e, ref, "arena", local, difficulty);
        if (!arenaXp.has(ref)) {
          arenaXp.add(ref);
          award(e, day, XP.arena[difficulty ?? "Easy"]);
        }
        const lang = normLanguage(e.meta?.language ?? e.meta?.lang);
        if (lang === "python") unlock("arena-python", e.at);
        if (lang === "javascript") unlock("arena-javascript", e.at);
        break;
      }
      case "daily_done": {
        dailyDays.add(day);
        if (ref) addToken(e, ref, "daily", local, difficulty);
        if (!dailyXpDays.has(day)) {
          dailyXpDays.add(day);
          award(e, day, XP.dailyDone);
        }
        break;
      }
      case "review": {
        const key = `${ref}|${day}`;
        if (reviewKeys.has(key)) break;
        reviewKeys.add(key);
        reviews++;
        award(e, day, XP.review);
        if (reviews >= 10) unlock("reviews-10", e.at);
        if (reviews >= 100) unlock("reviews-100", e.at);
        break;
      }
      case "mock_done":
        mocks++;
        award(e, day, XP.mock);
        unlock("first-mock", e.at);
        break;
      case "tracker_add":
        if (!trackerXp.has(ref)) {
          trackerXp.add(ref);
          award(e, day, XP.trackerAdd);
        }
        break;
      default:
        break;
    }

    if (SOLVE_KINDS.has(e.kind)) {
      if (held >= 1) unlock("first-solve", e.at);
      for (const n of [10, 50, 100, 250, 500]) if (held >= n) unlock(`solved-${n}`, e.at);
      if (difficulty === "Hard") unlock("first-hard", e.at);
      if (local.hour < 5) unlock("night-owl", e.at);
      else if (local.hour < 8) unlock("early-bird", e.at);
    }
  }

  // Day-based achievements.
  const streak = computeStreak(practiceFirstAt.keys(), today);
  const practiceDays = [...practiceFirstAt.keys()].sort();
  for (const n of [3, 7, 30, 100]) {
    const d = practiceDays.find((x) => (streak.timeline[x] ?? 0) >= n);
    if (d) unlock(`streak-${n}`, practiceFirstAt.get(d)!);
  }
  for (const d of practiceDays) {
    if (dowOfKey(d) === 0 && practiceFirstAt.has(addDays(d, -1))) {
      unlock("weekend-warrior", practiceFirstAt.get(d)!);
      break;
    }
  }
  const dd = [...dailyDays].sort();
  let run = 0;
  let bestDailyRun = 0;
  for (let i = 0; i < dd.length; i++) {
    run = i > 0 && dayDiff(dd[i - 1], dd[i]) === 1 ? run + 1 : 1;
    bestDailyRun = Math.max(bestDailyRun, run);
    if (run >= 5) {
      // The unlock moment is the first daily_done of that day.
      const at = events.filter((e) => e.kind === "daily_done" && localTime(new Date(e.at), tz).day === dd[i]).map((e) => e.at).sort()[0];
      unlock("daily-5", at);
      break;
    }
  }
  const anyDays = [...anyDayFirstAt.keys()].sort();
  for (let i = 1; i < anyDays.length; i++) {
    if (dayDiff(anyDays[i - 1], anyDays[i]) > 14) {
      unlock("comeback", anyDayFirstAt.get(anyDays[i])!);
      break;
    }
  }

  const surviving = ledger.filter((l) => !l.cancelled).map((l) => l.entry);
  const byKind: Partial<Record<ActivityKind, number>> = {};
  let total = 0;
  for (const x of surviving) {
    total += x.xp;
    byKind[x.kind] = (byKind[x.kind] ?? 0) + x.xp;
    stat(x.day).xp += x.xp;
  }

  // Progress toward this weekend: how many of its two days already have practice.
  const dow = dowOfKey(today);
  const weekendNow = dow === 6 ? [today] : dow === 0 ? [addDays(today, -1), today] : [];
  const weekendBest = weekendNow.filter((d) => practiceFirstAt.has(d)).length;
  const progressValue: Record<string, number> = {
    "first-solve": Math.min(1, maxHeld),
    "streak-3": streak.longest,
    "streak-7": streak.longest,
    "streak-30": streak.longest,
    "streak-100": streak.longest,
    "solved-10": held,
    "solved-50": held,
    "solved-100": held,
    "solved-250": held,
    "solved-500": held,
    "reviews-10": reviews,
    "reviews-100": reviews,
    "first-mock": Math.min(1, mocks),
    "daily-5": bestDailyRun,
    "weekend-warrior": weekendBest,
  };

  const achievements: Achievement[] = ACHIEVEMENTS.map((def) => {
    const u = unlocked.get(def.id);
    const target = def.target ?? 1;
    const value = u ? target : Math.min(target, progressValue[def.id] ?? 0);
    return { ...def, unlockedAt: u?.at ?? null, detail: u?.detail, progress: { value, target } };
  });

  // One entry per problem still counted as solved (a problem unticked and ticked again keeps its latest solve).
  const solves = [...holders.values()]
    .filter((h) => h.solve)
    .map((h) => h.solve!)
    .sort((a, b) => a.at.localeCompare(b.at));
  for (const s of solves) stat(s.day).solves++;

  return {
    today,
    xp: { total, ledger: surviving, byKind },
    level: levelFromXp(total),
    streak,
    achievements,
    solves,
    days,
    reviews,
    dailyDays: dd,
  };
}

/* ------------------------------------------------------------------ */
/* Weekly goal                                                         */
/* ------------------------------------------------------------------ */

export const GOALS_KEY = "cf:goals";
export const ACHIEVEMENTS_SEEN_KEY = "cf:achievements-seen";

export interface Goals {
  /** Problems per ISO week. */
  weeklyTarget: number;
  /** Rating used for the Codeforces problem of the day. */
  cfRating?: number;
}

export const DEFAULT_GOALS: Goals = { weeklyTarget: 7 };

export const clampTarget = (n: number) => Math.min(200, Math.max(1, Math.round(Number.isFinite(n) ? n : DEFAULT_GOALS.weeklyTarget)));

export interface IsoWeek {
  year: number;
  week: number;
  label: string; // "2026-W50"
  start: string; // Monday
  end: string; // Sunday
}

export function isoWeek(day: string): IsoWeek {
  const d = new Date(`${day}T00:00:00Z`);
  const mondayOffset = (d.getUTCDay() + 6) % 7;
  const start = addDays(day, -mondayOffset);
  const thursday = new Date(`${addDays(start, 3)}T00:00:00Z`);
  const year = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week1Monday = Date.UTC(year, 0, 4 - ((jan4.getUTCDay() + 6) % 7));
  const week = 1 + Math.round((Date.parse(`${start}T00:00:00Z`) - week1Monday) / (7 * 86400_000));
  return { year, week, label: `${year}-W${pad(week)}`, start, end: addDays(start, 6) };
}

export interface WeeklyProgress extends IsoWeek {
  solved: number;
  target: number;
  progress: number; // 0..1 (capped)
  /** Days left after today in this ISO week. */
  daysLeft: number;
  perDay: { day: string; solves: number }[];
}

export function weeklyProgress(solves: SolveEntry[], target: number, today: string): WeeklyProgress {
  const w = isoWeek(today);
  const perDay = Array.from({ length: 7 }, (_, i) => ({ day: addDays(w.start, i), solves: 0 }));
  for (const s of solves) {
    const i = dayDiff(w.start, s.day);
    if (i >= 0 && i < 7) perDay[i].solves++;
  }
  const solved = perDay.reduce((n, d) => n + d.solves, 0);
  const t = clampTarget(target);
  return { ...w, solved, target: t, progress: Math.min(1, solved / t), daysLeft: dayDiff(today, w.end), perDay };
}

/* ------------------------------------------------------------------ */
/* Year in review                                                      */
/* ------------------------------------------------------------------ */

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface YearReview {
  year: number;
  problems: number;
  xp: number;
  activeDays: number;
  longestStreak: number;
  reviews: number;
  dailies: number;
  arenaSolves: number;
  difficulty: Record<Difficulty | "Unknown", number>;
  months: { month: number; key: string; problems: number; xp: number; activeDays: number }[];
  busiestMonth: { month: number; problems: number; xp: number } | null;
  topTags: { name: string; count: number }[];
  topSheets: { id: string; count: number }[];
  achievements: Achievement[];
  firstDay: string | null;
  lastDay: string | null;
}

/** Years with any activity, newest first, always including the current one. */
export function activityYears(e: Engagement): number[] {
  const ys = new Set<number>([Number(e.today.slice(0, 4))]);
  for (const d of Object.keys(e.days)) ys.add(Number(d.slice(0, 4)));
  return [...ys].sort((a, b) => b - a);
}

export function yearInReview(
  e: Engagement,
  year: number,
  /** tagsOf receives the normalised ref (see normRef). */
  opts: { tzOffset?: number; tagsOf?: (ref: string) => string[] } = {},
): YearReview {
  const y = String(year);
  const inYear = (day: string) => day.startsWith(`${y}-`);
  const solves = e.solves.filter((s) => inYear(s.day));
  const months = MONTHS.map((_, m) => ({ month: m, key: `${y}-${pad(m + 1)}`, problems: 0, xp: 0, activeDays: 0 }));
  const difficulty: YearReview["difficulty"] = { Easy: 0, Medium: 0, Hard: 0, Unknown: 0 };
  const tags = new Map<string, number>();
  const sheets = new Map<string, number>();
  for (const s of solves) {
    months[Number(s.day.slice(5, 7)) - 1].problems++;
    difficulty[s.difficulty ?? "Unknown"]++;
    for (const t of new Set([...s.tags, ...(opts.tagsOf?.(s.ref) ?? [])])) tags.set(t, (tags.get(t) ?? 0) + 1);
    if (s.sheetId) sheets.set(s.sheetId, (sheets.get(s.sheetId) ?? 0) + 1);
  }
  let xp = 0;
  for (const l of e.xp.ledger) {
    if (!inYear(l.day)) continue;
    xp += l.xp;
    months[Number(l.day.slice(5, 7)) - 1].xp += l.xp;
  }
  const activeDays = Object.entries(e.days)
    .filter(([d, s]) => inYear(d) && s.practice > 0)
    .map(([d]) => d)
    .sort();
  for (const d of activeDays) months[Number(d.slice(5, 7)) - 1].activeDays++;
  const yearEnd = `${y}-12-31`;
  const streak = computeStreak(activeDays, e.today < yearEnd ? e.today : yearEnd);
  const busiest = [...months].sort((a, b) => b.problems - a.problems || b.xp - a.xp || a.month - b.month)[0];
  const ledgerYear = e.xp.ledger.filter((l) => inYear(l.day));
  return {
    year,
    problems: solves.length,
    xp,
    activeDays: activeDays.length,
    longestStreak: streak.longest,
    reviews: ledgerYear.filter((l) => l.kind === "review").length,
    dailies: e.dailyDays.filter(inYear).length,
    arenaSolves: solves.filter((s) => s.ref.startsWith("arena:")).length,
    difficulty,
    months,
    busiestMonth: busiest && (busiest.problems || busiest.xp) ? { month: busiest.month, problems: busiest.problems, xp: busiest.xp } : null,
    topTags: [...tags.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 8),
    topSheets: [...sheets.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)).slice(0, 5),
    achievements: e.achievements.filter((a) => a.unlockedAt && localTime(new Date(a.unlockedAt), opts.tzOffset).day.startsWith(`${y}-`)),
    firstDay: activeDays[0] ?? null,
    lastDay: activeDays.at(-1) ?? null,
  };
}

/** Plain-text summary for the "Copy summary" button. */
export function reviewSummaryText(r: YearReview, opts: { sheetTitle?: (id: string) => string; platform?: string[] } = {}): string {
  const lines = [
    `My ${r.year} in practice (CodFollow)`,
    "",
    `Problems solved: ${r.problems.toLocaleString("en-US")}`,
    `XP earned: ${r.xp.toLocaleString("en-US")}`,
    `Active days: ${r.activeDays}`,
    `Longest streak: ${r.longestStreak} day${r.longestStreak === 1 ? "" : "s"}`,
  ];
  if (r.busiestMonth) lines.push(`Busiest month: ${MONTHS[r.busiestMonth.month]} (${r.busiestMonth.problems} problems)`);
  if (r.reviews) lines.push(`Reviews: ${r.reviews}`);
  if (r.dailies) lines.push(`Daily challenges: ${r.dailies}`);
  if (r.topTags.length) lines.push(`Top topics: ${r.topTags.slice(0, 3).map((t) => t.name).join(", ")}`);
  if (r.topSheets.length) lines.push(`Top sheets: ${r.topSheets.slice(0, 3).map((s) => opts.sheetTitle?.(s.id) ?? s.id).join(", ")}`);
  if (r.achievements.length) lines.push(`Achievements unlocked: ${r.achievements.length} (${r.achievements.map((a) => a.name).join(", ")})`);
  if (opts.platform?.length) lines.push("", ...opts.platform);
  return lines.join("\n");
}
