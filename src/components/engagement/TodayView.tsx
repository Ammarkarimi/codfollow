"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, BookOpenCheck, CalendarDays, CalendarRange, CheckCircle2, Circle, Code2, Coffee, ExternalLink, Flame, Gauge, Layers, Link2, Lock, RefreshCw, Target, Trophy,
} from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import { PlatformDot } from "@/components/PlatformDot";
import { Card, PageHeader, fmt } from "@/components/ui";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { recordActivity, type ActivityEvent } from "@/lib/activity";
import type { ContestFeed } from "@/lib/contests";
import { cfBand, type DailyPayload } from "@/lib/daily";
import { addDays } from "@/lib/dates";
import {
  clampTarget, DEFAULT_GOALS, GOALS_KEY, localDayKey, normRef, REST_EVERY, weeklyProgress, XP_RULES,
  type Achievement, type Engagement, type Goals,
} from "@/lib/gamification";
import { hasAnyHandle, type ProfileConfig } from "@/lib/share";
import { isDue } from "@/lib/srs";
import type { TrackedQuestion } from "@/lib/tracker";
import { AchievementIcon } from "./AchievementIcon";
import { AchievementToast } from "./AchievementToast";
import { ActivityStrip } from "./ActivityStrip";
import { useEngagement } from "./useEngagement";

/* ---------------- helpers ---------------- */

const dayLabel = (key: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", month: "short", day: "numeric" }) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

function greeting(hour: number) {
  if (hour < 5) return "Up late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function countdown(ms: number): string {
  if (ms <= 0) return "live now";
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  return d ? `in ${d}d ${h}h` : h ? `in ${h}h ${mm}m` : `in ${mm}m`;
}

function ago(iso: string, now: Date): string {
  const mins = Math.round((now.getTime() - Date.parse(iso)) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function DifficultyChip({ value }: { value?: string }) {
  if (!value) return null;
  return <span className="chip !py-0 !text-[11px]">{value}</span>;
}

/** Done / not done: always an icon plus words, never colour alone. */
function Check({ done, label }: { done: boolean; label: string }) {
  return done ? (
    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[var(--good-ink)]" aria-label={`${label}: done`} />
  ) : (
    <Circle size={18} className="mt-0.5 shrink-0 text-ink-3" aria-label={`${label}: not done yet`} />
  );
}

/* ---------------- data hooks ---------------- */

function useDaily(rating: number, enabled: boolean, now: Date | null) {
  const [data, setData] = useState<DailyPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/daily?rating=${rating}`);
      if (!res.ok) throw new Error("Couldn't load today's problems");
      setData((await res.json()) as DailyPayload);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [rating]);
  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);
  // New picks at UTC midnight: refresh if the page stays open across it.
  const stale = !!data && !!now && now.getTime() >= Date.parse(data.resetsAt);
  useEffect(() => {
    if (stale && !loading) void load();
  }, [stale]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, loading, reload: load };
}

function useContests(enabled: boolean) {
  const [feed, setFeed] = useState<ContestFeed | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    fetch("/api/contests")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: ContestFeed) => setFeed(j))
      .catch(() => setError(true));
  }, [enabled]);
  return { feed, error };
}

/* ---------------- page ---------------- */

export function TodayView() {
  const { events, engagement: e, sheets, hydrated, now } = useEngagement();
  const [goals, setGoals] = useLocalStorage<Goals>(GOALS_KEY, DEFAULT_GOALS);
  const [profile] = useLocalStorage<ProfileConfig>(STORAGE.profile, { handles: {} });
  const [tracker] = useLocalStorage<TrackedQuestion[]>(STORAGE.tracker, []);
  const [progress] = useLocalStorage<Record<string, Record<string, boolean>>>(STORAGE.sheetProgress, {});
  const rating = cfBand(goals.cfRating ?? 1200);
  const daily = useDaily(rating, hydrated, now);
  const contests = useContests(hydrated);

  if (!hydrated || !e || !now) return <div className="py-24 text-center text-sm text-ink-2" aria-busy="true">Loading your day…</div>;

  const isNew = events.length === 0;
  const xpToday = e.xp.ledger.filter((l) => l.day === e.today).reduce((s, l) => s + l.xp, 0);

  return (
    <div className="space-y-4">
      <PageHeader title={`${greeting(now.getHours())}`} sub={now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}>
        {xpToday > 0 && <span className="chip self-center !py-1">+{fmt(xpToday)} XP today</span>}
        <Link href="/review" className="btn">
          <CalendarRange size={14} aria-hidden /> Year in review
        </Link>
      </PageHeader>

      {isNew && <GettingStarted connected={hasAnyHandle(profile.handles)} />}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <StreakCard e={e} />
        <LevelCard e={e} />
        <WeeklyGoalCard e={e} goals={goals} setGoals={setGoals} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <TodaysPlan e={e} events={events} daily={daily} rating={rating} setRating={(r) => setGoals((g) => ({ ...g, cfRating: r }))} tracker={tracker} contests={contests} now={now} />
        <div className="grid content-start gap-4">
          <Card title="Last 7 days">
            <ActivityStrip engagement={e} />
          </Card>
          <ContinueCard events={events} sheets={sheets} progress={progress} now={now} />
        </div>
      </div>

      <Achievements e={e} />
      <QuickLinks />
      <AchievementToast />
    </div>
  );
}

/* ---------------- sections ---------------- */

function GettingStarted({ connected }: { connected: boolean }) {
  const steps = [
    { done: connected, href: "/connect", icon: Link2, title: "Connect your profiles", body: "Add public usernames to see every platform on one dashboard. Optional, and no account needed." },
    { done: false, href: "/sheets", icon: Layers, title: "Pick a sheet", body: "Tick problems as you solve them. Each one earns XP and joins your review queue." },
    { done: false, href: "/arena", icon: Code2, title: "Try the practice arena", body: "Solve in the browser with instant test results." },
    { done: false, href: "#plan", icon: Target, title: "Do today's challenge", body: "One problem a day is enough to start a streak." },
  ];
  return (
    <Card title="Welcome to your daily home">
      <p className="mb-4 text-sm text-ink-2">
        This page builds a plan for each day from what you do here: XP, a practice streak with rest days, a weekly goal and achievements. Your progress is stored in this browser.
      </p>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map(({ done, href, icon: Icon, title, body }, i) => (
          <li key={title}>
            <Link href={href} className="flex h-full gap-3 rounded-lg border border-line p-3 transition-colors hover:bg-surface-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold">{i + 1}</span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Icon size={14} aria-hidden /> {title}
                </span>
                <span className="mt-0.5 block text-xs text-ink-2">{body}</span>
                {done && (
                  <span className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--good-ink)]">
                    <CheckCircle2 size={12} aria-hidden /> Done
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function StreakCard({ e }: { e: Engagement }) {
  const s = e.streak;
  let status: React.ReactNode;
  if (s.todayDone)
    status = (
      <span className="inline-flex items-center gap-1.5 text-[var(--good-ink)]">
        <CheckCircle2 size={14} aria-hidden /> Practised today
      </span>
    );
  else if (s.current > 0)
    status = (
      <span className="inline-flex items-center gap-1.5 text-ink-2">
        <Circle size={14} aria-hidden /> Practise today to make it {s.current + 1}
      </span>
    );
  else
    status = (
      <span className="inline-flex items-center gap-1.5 text-ink-2">
        <Circle size={14} aria-hidden /> Solve or review one problem to start a streak
      </span>
    );

  const restNote =
    s.current === 0 ? null : s.restAvailable ? (
      <>A rest day is available: if today gets away from you, your streak is safe.</>
    ) : (
      <>
        Rest day used {dayLabel(s.restDays.at(-1) ?? s.allRestDays.at(-1)!, { weekday: "long" })}. The next one is available{" "}
        {dayLabel(s.restAvailableOn!, { weekday: "short", month: "short", day: "numeric" })}.
      </>
    );

  return (
    <Card title={<span className="inline-flex items-center gap-1.5"><Flame size={15} className="text-accent" aria-hidden /> Practice streak</span>}>
      <div className="flex items-baseline gap-2">
        <span className="text-4xl font-semibold tracking-tight">{s.current}</span>
        <span className="text-sm text-ink-2">{s.current === 1 ? "day" : "days"}</span>
        <span className="ml-auto text-xs text-ink-3">longest {fmt(s.longest)}</span>
      </div>
      <div className="mt-2 text-sm">{status}</div>
      {restNote && (
        <p className="mt-2 flex gap-1.5 text-xs text-ink-2">
          <Coffee size={13} className="mt-0.5 shrink-0" aria-hidden />
          <span>{restNote}</span>
        </p>
      )}
      <details className="mt-3 text-xs text-ink-2">
        <summary className="cursor-pointer select-none text-accent">How rest days work</summary>
        <p className="mt-1.5">
          Missing a single day won&apos;t reset your streak: one missed day in any {REST_EVERY} is covered automatically as a rest day. Two missed days in a row, or a second miss within{" "}
          {REST_EVERY} days, start a new streak. Rest days keep the streak alive but don&apos;t add to it. Days follow your own time zone, and any practice counts: a sheet tick, an arena
          submission, a review, a daily challenge or a mock interview.
        </p>
      </details>
    </Card>
  );
}

function LevelCard({ e }: { e: Engagement }) {
  const l = e.level;
  return (
    <Card title={<span className="inline-flex items-center gap-1.5"><Trophy size={15} className="text-accent" aria-hidden /> Level {l.level} · {l.title}</span>}>
      <div className="flex items-baseline gap-2">
        <span className="text-4xl font-semibold tracking-tight">{fmt(l.xp)}</span>
        <span className="text-sm text-ink-2">XP</span>
      </div>
      <div className="mt-3 space-y-1">
        <Meter value={l.into} max={l.next - l.floor} label={`Progress to level ${l.level + 1}`} />
        <div className="flex text-xs text-ink-2">
          <span className="tabular">
            {fmt(l.into)} / {fmt(l.next - l.floor)}
          </span>
          <span className="ml-auto">
            {fmt(l.needed)} XP to level {l.level + 1}
            {l.nextTitle && l.nextTitle.level === l.level + 1 ? ` (${l.nextTitle.title})` : ""}
          </span>
        </div>
      </div>
      <details className="mt-3 text-xs text-ink-2">
        <summary className="cursor-pointer select-none text-accent">How XP works</summary>
        <table className="mt-1.5 w-full">
          <tbody>
            {XP_RULES.map((r) => (
              <tr key={r.label} className="border-t border-line first:border-0">
                <td className="py-1 pr-2">
                  {r.label} <span className="text-ink-3">({r.note})</span>
                </td>
                <td className="py-1 text-right font-medium text-ink tabular">{r.xp}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1.5">Each level needs 50 XP more than the one before (50, 100, 150, …).</p>
      </details>
    </Card>
  );
}

function WeeklyGoalCard({ e, goals, setGoals }: { e: Engagement; goals: Goals; setGoals: (fn: (g: Goals) => Goals) => void }) {
  const w = weeklyProgress(e.solves, goals.weeklyTarget, e.today);
  const [draft, setDraft] = useState(String(w.target));
  useEffect(() => setDraft(String(w.target)), [w.target]);
  const commit = () => {
    const n = clampTarget(Number(draft));
    setGoals((g) => ({ ...g, weeklyTarget: n }));
    setDraft(String(n));
  };
  const reached = w.solved >= w.target;
  return (
    <Card
      title={<span className="inline-flex items-center gap-1.5"><Target size={15} className="text-accent" aria-hidden /> Weekly goal</span>}
      action={<span className="text-xs text-ink-3">{dayLabel(w.start, { month: "short", day: "numeric" })} – {dayLabel(w.end, { month: "short", day: "numeric" })}</span>}
    >
      <div className="flex items-baseline gap-2">
        <span className="text-4xl font-semibold tracking-tight">{w.solved}</span>
        <span className="text-sm text-ink-2">of {w.target} problems</span>
      </div>
      <div className="mt-3 space-y-1">
        <Meter value={w.solved} max={w.target} label="Weekly goal progress" />
        <div className="text-xs text-ink-2">
          {reached ? (
            <span className="inline-flex items-center gap-1 text-[var(--good-ink)]">
              <CheckCircle2 size={12} aria-hidden /> Goal reached. Anything more is a bonus.
            </span>
          ) : (
            <>
              {w.target - w.solved} to go · {w.daysLeft === 0 ? "last day of the week" : `${w.daysLeft} day${w.daysLeft === 1 ? "" : "s"} left`}
            </>
          )}
        </div>
      </div>
      <form
        className="mt-3 flex items-center gap-2 text-xs text-ink-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          commit();
        }}
      >
        <label htmlFor="weekly-target">Problems per week</label>
        <input id="weekly-target" type="number" min={1} max={200} inputMode="numeric" className="input !w-20 !py-1" value={draft} onChange={(ev) => setDraft(ev.target.value)} onBlur={commit} />
      </form>
      <p className="mt-2 text-[11px] text-ink-3">Counts different problems solved Monday to Sunday: sheet ticks, arena solves and daily challenges.</p>
    </Card>
  );
}

function TodaysPlan({
  e, events, daily, rating, setRating, tracker, contests, now,
}: {
  e: Engagement;
  events: ActivityEvent[];
  daily: ReturnType<typeof useDaily>;
  rating: number;
  setRating: (r: number) => void;
  tracker: TrackedQuestion[];
  contests: ReturnType<typeof useContests>;
  now: Date;
}) {
  const today = e.today;
  const onToday = (ev: ActivityEvent) => localDayKey(ev.at) === today;
  const d = daily.data;

  const dailyDone = (url: string | undefined, date?: string) =>
    !!url && events.some((ev) => ev.kind === "daily_done" && normRef(ev.ref) === normRef(url) && (onToday(ev) || (date && ev.meta?.date === date)));
  const lcDone = dailyDone(d?.leetcode?.url, d?.leetcode?.date);
  const cfDone = dailyDone(d?.codeforces?.url, d?.date);
  const arenaRef = d?.arena ? `arena:${d.arena.slug}` : null;
  const arenaDone = !!arenaRef && events.some((ev) => ev.kind === "arena_solve" && normRef(ev.ref) === normRef(arenaRef) && onToday(ev));

  // Solving the arena problem of the day counts as today's daily challenge, recorded once.
  const recorded = useRef(new Set<string>());
  useEffect(() => {
    if (!arenaDone || !d?.arena || !arenaRef) return;
    const key = `${today}|${arenaRef}`;
    if (recorded.current.has(key) || dailyDone(arenaRef, d.date)) return;
    recorded.current.add(key);
    recordActivity({ kind: "daily_done", ref: arenaRef, title: d.arena.title, meta: { source: "arena", difficulty: d.arena.difficulty, date: d.date } });
  }, [arenaDone, arenaRef, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const markDone = (source: "leetcode" | "codeforces", p: { url: string; title: string; difficulty?: string; tags: string[]; date: string }) => {
    if (dailyDone(p.url, p.date)) return;
    recordActivity({
      kind: "daily_done",
      ref: p.url,
      title: p.title,
      meta: { source, date: p.date, ...(p.difficulty ? { difficulty: p.difficulty } : {}), ...(p.tags.length ? { tags: p.tags.join(",") } : {}) },
    });
  };
  const dailyXpTaken = e.dailyDays.includes(today);

  const due = tracker.filter((q) => q.srs && isDue(q.srs)).length;
  const reviewedToday = events.filter((ev) => ev.kind === "review" && onToday(ev)).length;
  const next = contests.feed?.contests.find((c) => Date.parse(c.start) > now.getTime());

  return (
    <section id="plan" className="card min-w-0 scroll-mt-20 p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-semibold">Today&apos;s plan</h2>
        <span className="text-xs text-ink-3">{dailyXpTaken ? "Daily bonus earned" : "First daily challenge today: +15 XP"}</span>
        {daily.error && (
          <button className="btn ml-auto !py-1 text-xs" onClick={() => void daily.reload()}>
            <RefreshCw size={12} aria-hidden /> Retry
          </button>
        )}
      </div>
      <ul className="divide-y divide-[var(--border)]">
        {/* LeetCode daily */}
        <li className="flex gap-3 py-3 first:pt-0">
          <Check done={lcDone} label="LeetCode daily" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs text-ink-2">
              <PlatformDot id="leetcode" /> LeetCode daily challenge
            </div>
            {d?.leetcode ? (
              <>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <a href={d.leetcode.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                    {d.leetcode.title}
                  </a>
                  <DifficultyChip value={d.leetcode.difficulty} />
                </div>
                {d.leetcode.tags.length > 0 && <div className="mt-0.5 text-xs text-ink-3">{d.leetcode.tags.slice(0, 4).join(" · ")}</div>}
              </>
            ) : (
              <div className="mt-0.5 text-sm text-ink-2">{daily.loading || !d ? (daily.error ? daily.error : "Loading…") : d.errors.leetcode ?? "Not available"}</div>
            )}
          </div>
          {d?.leetcode && (
            <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
              <a href={d.leetcode.url} target="_blank" rel="noreferrer" className="btn !py-1 text-xs">
                <ExternalLink size={12} aria-hidden /> Open
              </a>
              {lcDone ? (
                <span className="text-xs text-[var(--good-ink)]">Solved</span>
              ) : (
                <button className="btn btn-primary !py-1 text-xs" onClick={() => markDone("leetcode", d.leetcode!)}>
                  I solved it
                </button>
              )}
            </div>
          )}
        </li>

        {/* Arena problem of the day (only once the arena has problems) */}
        {d?.arena && (
          <li className="flex gap-3 py-3">
            <Check done={arenaDone} label="Arena problem of the day" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs text-ink-2">
                <Code2 size={12} aria-hidden /> Arena problem of the day
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <Link href={d.arena.url} className="font-medium hover:underline">
                  {d.arena.title}
                </Link>
                <DifficultyChip value={d.arena.difficulty} />
              </div>
              <div className="mt-0.5 text-xs text-ink-3">{arenaDone ? "Accepted today. It's ticked off automatically." : "Ticks itself off when all tests pass."}</div>
            </div>
            <Link href={d.arena.url} className="btn shrink-0 self-start !py-1 text-xs">
              {arenaDone ? "Review" : "Solve"} <ArrowRight size={12} aria-hidden />
            </Link>
          </li>
        )}

        {/* Codeforces problem of the day */}
        <li className="flex gap-3 py-3">
          <Check done={cfDone} label="Codeforces problem of the day" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
              <PlatformDot id="codeforces" /> Codeforces problem of the day near
              <select className="input !w-auto !px-1.5 !py-0 !text-xs" value={rating} onChange={(ev) => setRating(Number(ev.target.value))} aria-label="Codeforces rating for the problem of the day">
                {Array.from({ length: 28 }, (_, i) => 800 + i * 100).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            {d?.codeforces ? (
              <>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <a href={d.codeforces.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                    {d.codeforces.key}. {d.codeforces.name}
                  </a>
                  <span className="chip !py-0 !text-[11px] tabular">{d.codeforces.rating}</span>
                </div>
                <div className="mt-0.5 text-xs text-ink-3">{d.codeforces.tags.slice(0, 4).join(" · ")}</div>
              </>
            ) : (
              <div className="mt-0.5 text-sm text-ink-2">{daily.loading || !d ? (daily.error ? daily.error : "Loading…") : d.errors.codeforces ?? "Not available"}</div>
            )}
          </div>
          {d?.codeforces && (
            <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
              <a href={d.codeforces.url} target="_blank" rel="noreferrer" className="btn !py-1 text-xs">
                <ExternalLink size={12} aria-hidden /> Open
              </a>
              {cfDone ? (
                <span className="text-xs text-[var(--good-ink)]">Solved</span>
              ) : (
                <button className="btn !py-1 text-xs" onClick={() => markDone("codeforces", { url: d.codeforces!.url, title: `${d.codeforces!.key}. ${d.codeforces!.name}`, tags: d.codeforces!.tags, date: d.date })}>
                  I solved it
                </button>
              )}
            </div>
          )}
        </li>

        {/* Reviews */}
        <li className="flex gap-3 py-3">
          <Check done={tracker.length > 0 && due === 0} label="Reviews" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs text-ink-2">
              <BookOpenCheck size={12} aria-hidden /> Spaced-repetition reviews
            </div>
            <div className="mt-0.5 text-sm">
              {tracker.length === 0 ? (
                <span className="text-ink-2">Nothing to review yet. Problems you tick or add to the tracker come back here before you forget them.</span>
              ) : due > 0 ? (
                <span>
                  <strong className="tabular">{due}</strong> due today{reviewedToday ? <span className="text-ink-2"> · {reviewedToday} reviewed so far</span> : null}
                </span>
              ) : (
                <span className="text-ink-2">All caught up{reviewedToday ? `: ${reviewedToday} reviewed today` : ""}.</span>
              )}
            </div>
          </div>
          <Link href="/tracker" className="btn shrink-0 self-start !py-1 text-xs">
            {due > 0 ? "Review now" : tracker.length ? "Open tracker" : "Add problems"} <ArrowRight size={12} aria-hidden />
          </Link>
        </li>

        {/* Next contest */}
        <li className="flex gap-3 py-3 last:pb-0">
          <CalendarDays size={18} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-xs text-ink-2">Next contest</div>
            {next ? (
              <>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <PlatformDot id={next.platform} />
                  <a href={next.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                    {next.name}
                  </a>
                </div>
                <div className="mt-0.5 text-xs text-ink-2">
                  <strong className="text-ink">{countdown(Date.parse(next.start) - now.getTime())}</strong> ·{" "}
                  {new Date(next.start).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </div>
              </>
            ) : (
              <div className="mt-0.5 text-sm text-ink-2">{contests.error ? "Contest feeds are unavailable right now." : contests.feed ? "No upcoming contests found." : "Loading…"}</div>
            )}
          </div>
          <Link href="/contests" className="btn shrink-0 self-start !py-1 text-xs">
            All contests <ArrowRight size={12} aria-hidden />
          </Link>
        </li>
      </ul>
    </section>
  );
}

function ContinueCard({
  events, sheets, progress, now,
}: {
  events: ActivityEvent[];
  sheets: Record<string, { title: string; sections: { name: string; refs: string[] }[] }>;
  progress: Record<string, Record<string, boolean>>;
  now: Date;
}) {
  const last = useMemo(() => {
    let best: ActivityEvent | null = null;
    for (const ev of events) if (ev.kind === "sheet_tick" && typeof ev.meta?.sheetId === "string" && ev.meta.sheetId && (!best || ev.at > best.at)) best = ev;
    return best;
  }, [events]);

  if (!last)
    return (
      <Card title="Continue where you left off">
        <p className="text-sm text-ink-2">Pick a sheet and tick problems as you go. Your place will be kept here.</p>
        <Link href="/sheets" className="btn mt-3">
          <Layers size={14} aria-hidden /> Browse sheets
        </Link>
      </Card>
    );

  const id = String(last.meta!.sheetId);
  const info = sheets[id];
  const total = info?.sections.reduce((n, s) => n + s.refs.length, 0) ?? 0;
  const done = Object.values(progress[id] ?? {}).filter(Boolean).length;
  return (
    <Card title="Continue where you left off">
      <div className="flex items-start gap-2">
        <Layers size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
        <div className="min-w-0">
          <div className="truncate font-medium">{info?.title ?? id}</div>
          <div className="truncate text-xs text-ink-2">
            Last ticked {last.title || "a problem"} · {ago(last.at, now)}
          </div>
        </div>
      </div>
      {total > 0 && (
        <div className="mt-3 space-y-1">
          <Meter value={done} max={total} label={`${info?.title ?? id} progress`} />
          <div className="text-xs text-ink-2 tabular">
            {done} / {total} solved
          </div>
        </div>
      )}
      <Link href={`/sheets/${encodeURIComponent(id)}`} className="btn btn-primary mt-3">
        Continue <ArrowRight size={14} aria-hidden />
      </Link>
    </Card>
  );
}

function AchievementRow({ a }: { a: Achievement }) {
  const unlocked = !!a.unlockedAt;
  const showProgress = !unlocked && a.progress && a.progress.target > 1;
  return (
    <li className="flex gap-3 rounded-lg border border-line p-3">
      <AchievementIcon group={a.group} unlocked={unlocked} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <span className={`text-sm font-medium ${unlocked ? "" : "text-ink-2"}`}>{a.name}</span>
          {unlocked ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--good-ink)]">
              <CheckCircle2 size={11} aria-hidden /> {shortDate(a.unlockedAt!)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-3">
              <Lock size={11} aria-hidden /> Locked
            </span>
          )}
        </div>
        <p className="text-xs text-ink-2">
          {unlocked ? a.description : a.howTo}
          {unlocked && a.detail ? ` (${a.detail})` : ""}
        </p>
        {showProgress && (
          <div className="mt-1.5 flex items-center gap-2">
            <Meter value={a.progress!.value} max={a.progress!.target} label={`${a.name} progress`} />
            <span className="shrink-0 text-[11px] text-ink-3 tabular">
              {a.progress!.value}/{a.progress!.target}
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

function Achievements({ e }: { e: Engagement }) {
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (window.location.hash === "#achievements") {
      setAll(true);
      requestAnimationFrame(() => document.getElementById("achievements")?.scrollIntoView({ block: "start" }));
    }
  }, []);
  const unlocked = e.achievements.filter((a) => a.unlockedAt).sort((a, b) => b.unlockedAt!.localeCompare(a.unlockedAt!));
  const recentCutoff = addDays(e.today, -14);
  const recent = unlocked.filter((a) => localDayKey(a.unlockedAt!) >= recentCutoff).slice(0, 4);
  const list = all ? [...unlocked, ...e.achievements.filter((a) => !a.unlockedAt)] : recent.length ? recent : unlocked.slice(0, 4);
  // Nearest locked goals, so there's always a next step in view.
  const nextUp = e.achievements
    .filter((a) => !a.unlockedAt && a.progress)
    .sort((a, b) => b.progress!.value / b.progress!.target - a.progress!.value / a.progress!.target)
    .slice(0, 2);

  return (
    <section id="achievements" className="card min-w-0 scroll-mt-20 p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-semibold">{all ? "All achievements" : recent.length ? "Recently unlocked" : "Achievements"}</h2>
        <span className="text-xs text-ink-3 tabular">
          {unlocked.length} of {e.achievements.length} unlocked
        </span>
        <button className="btn ml-auto !py-1 text-xs" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? "Show fewer" : `Show all ${e.achievements.length}`}
        </button>
      </div>
      {list.length === 0 && !all ? (
        <>
          <p className="mb-3 text-sm text-ink-2">No achievements yet. Here are two you can earn soon:</p>
          <ul className="grid gap-2 md:grid-cols-2">
            {nextUp.map((a) => (
              <AchievementRow key={a.id} a={a} />
            ))}
          </ul>
        </>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {list.map((a) => (
            <AchievementRow key={a.id} a={a} />
          ))}
        </ul>
      )}
      {!all && list.length > 0 && nextUp.length > 0 && (
        <p className="mt-3 text-xs text-ink-2">
          Next up: {nextUp.map((a) => `${a.name} (${a.progress!.value}/${a.progress!.target})`).join(", ")}
        </p>
      )}
    </section>
  );
}

function QuickLinks() {
  const links = [
    { href: "/arena", label: "Practice arena", icon: Code2 },
    { href: "/sheets", label: "Sheets", icon: Layers },
    { href: "/tracker", label: "Revision tracker", icon: BookOpenCheck },
    { href: "/contests", label: "Contests", icon: CalendarDays },
    { href: "/dashboard", label: "Dashboard", icon: Gauge },
    { href: "/review", label: "Year in review", icon: CalendarRange },
  ];
  return (
    <nav aria-label="Quick links" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {links.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className="card flex items-center gap-2 p-3 text-sm transition-colors hover:bg-surface-2">
          <Icon size={15} className="text-accent" aria-hidden /> {label}
        </Link>
      ))}
    </nav>
  );
}
