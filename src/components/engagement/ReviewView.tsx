"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CalendarRange, Code2, Layers, Link2, RefreshCw, Sunrise } from "lucide-react";
import { BarList, SegmentedBar } from "@/components/charts/Bars";
import { CopyButton } from "@/components/CopyButton";
import { PlatformName } from "@/components/PlatformDot";
import { Card, PageHeader, fmt } from "@/components/ui";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import type { Aggregate } from "@/lib/aggregate";
import { activityYears, MONTHS, normRef, reviewSummaryText, yearInReview } from "@/lib/gamification";
import { hasAnyHandle, profileQuery, type ProfileConfig } from "@/lib/share";
import type { TrackedQuestion } from "@/lib/tracker";
import { AchievementIcon } from "./AchievementIcon";
import { MonthlyColumns } from "./MonthlyColumns";
import { useEngagement } from "./useEngagement";

interface PlatformYear {
  submissions: number;
  activeDays: number;
  contests: number;
  bestContestRating: number | null;
  totalSolved: number;
  github: number;
  platforms: Aggregate["platforms"];
}

function platformYear(a: Aggregate, year: number): PlatformYear {
  const y = `${year}-`;
  const inYear = (cal: Record<string, number>) => Object.entries(cal).filter(([k, v]) => k.startsWith(y) && v > 0);
  const days = inYear(a.calendar);
  const contests = a.contests.filter((c) => c.date.startsWith(y));
  return {
    submissions: days.reduce((s, [, v]) => s + v, 0),
    activeDays: days.length,
    contests: contests.length,
    bestContestRating: contests.length ? Math.max(...contests.map((c) => c.rating)) : null,
    totalSolved: a.totalSolved,
    github: inYear(a.devCalendar).reduce((s, [, v]) => s + v, 0),
    platforms: a.platforms,
  };
}

/** Fetches the merged profile once per set of handles; per-year numbers are derived client-side. */
function usePlatformStats(profile: ProfileConfig, enabled: boolean) {
  const q = profileQuery(profile);
  const [state, setState] = useState<{ q: string; data: Aggregate | null; error: string | null; loading: boolean }>({ q: "", data: null, error: null, loading: false });
  useEffect(() => {
    if (!enabled || !hasAnyHandle(profile.handles)) return;
    let cancelled = false;
    setState({ q, data: null, error: null, loading: true });
    fetch(`/api/stats?${q}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Couldn't load platform stats");
        return j as Aggregate;
      })
      .then((data) => !cancelled && setState({ q, data, error: null, loading: false }))
      .catch((e: Error) => !cancelled && setState({ q, data: null, error: e.message, loading: false }));
    return () => {
      cancelled = true;
    };
  }, [q, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

function Figure({ label, value, sub, className = "" }: { label: string; value: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 p-4 ${className}`}>
      <div className="text-xs text-ink-2">{label}</div>
      <div className="mt-1 truncate text-2xl font-semibold tracking-tight">{value}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-ink-3">{sub}</div>}
    </div>
  );
}

export function ReviewView() {
  const { engagement: e, sheets, hydrated } = useEngagement();
  const [profile] = useLocalStorage<ProfileConfig>(STORAGE.profile, { handles: {} });
  const [tracker] = useLocalStorage<TrackedQuestion[]>(STORAGE.tracker, []);
  const [picked, setPicked] = useState<number | null>(null);
  const connected = hasAnyHandle(profile.handles);
  const stats = usePlatformStats(profile, hydrated);

  const years = useMemo(() => (e ? activityYears(e) : []), [e]);
  const year = picked ?? years[0];
  const tagIndex = useMemo(() => new Map(tracker.map((q) => [normRef(q.url), q.tags])), [tracker]);
  const review = useMemo(() => (e && year ? yearInReview(e, year, { tagsOf: (ref) => tagIndex.get(ref) ?? [] }) : null), [e, year, tagIndex]);
  const plat = useMemo(() => (stats.data && year ? platformYear(stats.data, year) : null), [stats.data, year]);

  if (!hydrated || !e || !review) return <div className="py-24 text-center text-sm text-ink-2" aria-busy="true">Loading your year…</div>;

  const sheetTitle = (id: string) => sheets[id]?.title ?? id;
  const isCurrent = year === Number(e.today.slice(0, 4));
  const empty = review.problems === 0 && review.activeDays === 0 && review.xp === 0;
  const platformLines = plat
    ? [
        `On my platforms in ${year}: ${fmt(plat.submissions)} submissions over ${plat.activeDays} active days` +
          (plat.contests ? `, ${plat.contests} rated contest${plat.contests === 1 ? "" : "s"}${plat.bestContestRating ? ` (best ${fmt(plat.bestContestRating)})` : ""}` : "") +
          (plat.github ? `, ${fmt(plat.github)} GitHub contributions` : ""),
        `Total solved across platforms: ${fmt(plat.totalSolved)}`,
      ]
    : [];
  const summary = reviewSummaryText(review, { sheetTitle, platform: platformLines });
  const busiest = review.busiestMonth;
  const diffTotal = review.difficulty.Easy + review.difficulty.Medium + review.difficulty.Hard;

  return (
    <div className="space-y-4">
      <PageHeader title="Year in review" sub={`Your ${year}${isCurrent ? " so far" : ""}, from the practice you logged here.`}>
        <select className="input !w-auto" value={year} onChange={(ev) => setPicked(Number(ev.target.value))} aria-label="Year">
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <CopyButton text={summary} label="Copy summary" />
      </PageHeader>

      {/* The share card: one hero figure, then the supporting numbers. */}
      <section className="card overflow-hidden" aria-label={`${year} summary`}>
        <div className="grid md:grid-cols-[minmax(240px,1fr)_2fr]">
          <div className="border-b border-line bg-accent-soft p-5 md:border-b-0 md:border-r">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
              <CalendarRange size={13} aria-hidden /> {year} in practice
            </div>
            <div className="mt-3 text-6xl font-semibold tracking-tight">{fmt(review.problems)}</div>
            <div className="mt-1 text-sm text-ink-2">{review.problems === 1 ? "problem solved" : "problems solved"}</div>
            {!empty && (
              <p className="mt-4 text-xs text-ink-2">
                From {review.firstDay ? new Date(`${review.firstDay}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "—"} to{" "}
                {review.lastDay ? new Date(`${review.lastDay}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "—"}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-px bg-[var(--border)] sm:grid-cols-3 [&>*]:bg-surface">
            <Figure label="XP earned" value={fmt(review.xp)} />
            <Figure label="Active days" value={fmt(review.activeDays)} sub={`of ${isCurrent ? "the year so far" : "365"}`} />
            <Figure label="Longest streak" value={`${review.longestStreak} ${review.longestStreak === 1 ? "day" : "days"}`} sub="rest days included" />
            <Figure label="Busiest month" value={busiest ? MONTHS[busiest.month] : "—"} sub={busiest ? `${busiest.problems} problems · ${fmt(busiest.xp)} XP` : "nothing logged yet"} />
            <Figure label="Achievements" value={review.achievements.length} sub={review.achievements.length ? "unlocked this year" : "none this year yet"} />
            <Figure label="Reviews · dailies" value={`${review.reviews} · ${review.dailies}`} sub={`${review.arenaSolves} arena solves`} />
          </div>
        </div>
      </section>

      {empty ? (
        <Card>
          <div className="py-6 text-center">
            <h2 className="font-semibold">Nothing logged in {year} yet</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-ink-2">
              Your review fills in as you practise here: tick problems in a sheet, solve in the arena, mark daily challenges done and grade reviews.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link href="/today" className="btn btn-primary">
                <Sunrise size={14} aria-hidden /> Today&apos;s plan
              </Link>
              <Link href="/sheets" className="btn">
                <Layers size={14} aria-hidden /> Sheets
              </Link>
              <Link href="/arena" className="btn">
                <Code2 size={14} aria-hidden /> Practice arena
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <>
          <Card title="Monthly activity">
            <MonthlyColumns months={review.months} year={year} />
          </Card>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card title="Top topics">
              {review.topTags.length ? (
                <BarList items={review.topTags} unit="solved" limit={8} />
              ) : (
                <p className="py-6 text-center text-sm text-ink-2">Topics appear for arena problems, daily challenges and problems in your revision tracker.</p>
              )}
            </Card>
            <Card title="Top sheets">
              {review.topSheets.length ? (
                <BarList items={review.topSheets.map((s) => ({ name: sheetTitle(s.id), count: s.count }))} unit="ticked" limit={5} />
              ) : (
                <p className="py-6 text-center text-sm text-ink-2">
                  No sheet ticks this year. <Link href="/sheets" className="text-accent underline underline-offset-2">Pick a sheet</Link>
                </p>
              )}
            </Card>
            <Card title="By difficulty">
              {diffTotal ? (
                <SegmentedBar
                  label={`Problems by difficulty in ${year}`}
                  parts={[
                    { name: "Easy", value: review.difficulty.Easy, color: "var(--ord-1)", ink: "var(--ord-1-ink)" },
                    { name: "Medium", value: review.difficulty.Medium, color: "var(--ord-2)", ink: "var(--ord-2-ink)" },
                    { name: "Hard", value: review.difficulty.Hard, color: "var(--ord-3)", ink: "var(--ord-3-ink)" },
                  ]}
                />
              ) : (
                <p className="py-6 text-center text-sm text-ink-2">No difficulty information for this year&apos;s problems.</p>
              )}
              {review.difficulty.Unknown > 0 && diffTotal > 0 && (
                <p className="mt-3 text-xs text-ink-3">{review.difficulty.Unknown} more without a difficulty label (e.g. Codeforces or imported sheets).</p>
              )}
            </Card>
          </div>
        </>
      )}

      {review.achievements.length > 0 && (
        <Card title={`Achievements unlocked in ${year}`}>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {[...review.achievements]
              .sort((a, b) => a.unlockedAt!.localeCompare(b.unlockedAt!))
              .map((a) => (
                <li key={a.id} className="flex items-center gap-3 rounded-lg border border-line p-3">
                  <AchievementIcon group={a.group} unlocked />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{a.name}</div>
                    <div className="text-xs text-ink-2">{new Date(a.unlockedAt!).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</div>
                  </div>
                </li>
              ))}
          </ul>
        </Card>
      )}

      <Card
        title="On your platforms"
        action={
          connected && stats.loading ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
              <RefreshCw size={12} className="animate-spin" aria-hidden /> Fetching live stats…
            </span>
          ) : undefined
        }
      >
        {!connected ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink-2">Connect your LeetCode, Codeforces and other profiles to add submissions, contests and GitHub contributions to your review.</p>
            <Link href="/connect" className="btn">
              <Link2 size={14} aria-hidden /> Connect profiles
            </Link>
          </div>
        ) : stats.error ? (
          <p className="text-sm text-ink-2">{stats.error}</p>
        ) : plat ? (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              <div className="rounded-lg border border-line">
                <Figure label="Submissions" value={fmt(plat.submissions)} sub={`in ${year}`} />
              </div>
              <div className="rounded-lg border border-line">
                <Figure label="Active days" value={fmt(plat.activeDays)} sub="on any platform" />
              </div>
              <div className="rounded-lg border border-line">
                <Figure label="Rated contests" value={fmt(plat.contests)} sub={plat.bestContestRating ? `best rating ${fmt(plat.bestContestRating)}` : "none this year"} />
              </div>
              <div className="rounded-lg border border-line">
                <Figure label="Solved, all time" value={fmt(plat.totalSolved)} sub="across platforms today" />
              </div>
              {plat.github > 0 && (
                <div className="rounded-lg border border-line">
                  <Figure label="GitHub contributions" value={fmt(plat.github)} sub={`in ${year}`} />
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
              {plat.platforms.filter((p) => p.ok).map((p) => (
                <PlatformName key={p.platform} id={p.platform} />
              ))}
            </div>
            <p className="mt-2 text-xs text-ink-3">Platform calendars only reach back about a year or two, so older years may be incomplete.</p>
          </>
        ) : (
          <p className="text-sm text-ink-2">Loading…</p>
        )}
      </Card>
    </div>
  );
}
