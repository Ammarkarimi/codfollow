"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, GitFork, Lightbulb, Star, Target, TrendingUp, Flame } from "lucide-react";
import { aggregate, type Insight } from "@/lib/aggregate";
import { PLATFORM_BY_ID, PLATFORMS, platformColor } from "@/lib/platforms/meta";
import { nextTier } from "@/lib/ratings";
import type { PlatformId, PlatformStats } from "@/lib/types";
import { SegmentedBar, BarList, Meter } from "./charts/Bars";
import { Heatmap } from "./charts/Heatmap";
import { RatingChart } from "./charts/RatingChart";
import { PlatformDot, PlatformName } from "./PlatformDot";
import { Card, StatTile, fmt } from "./ui";

const INSIGHT_ICON: Record<Insight["kind"], typeof Target> = { focus: Target, tier: TrendingUp, streak: Flame, momentum: TrendingUp, info: Lightbulb };
/** Label colour on a series fill (1-based slot), chosen per theme in globals.css for ≥4.5:1 contrast. */
const SERIES_INK = (slot: number) => `var(--series-${slot}-ink)`;

export function ProfileView({ platforms, name, actions }: { platforms: PlatformStats[]; name?: string; actions?: React.ReactNode }) {
  const [filter, setFilter] = useState<PlatformId | "all">("all");
  const [heat, setHeat] = useState<"coding" | "dev">("coding");
  const scoped = useMemo(() => (filter === "all" ? platforms : platforms.filter((p) => p.platform === filter)), [platforms, filter]);
  const a = useMemo(() => aggregate(scoped), [scoped]);
  const full = useMemo(() => (filter === "all" ? a : aggregate(platforms)), [a, platforms, filter]);
  const okPlatforms = platforms.filter((p) => p.ok);
  const failed = platforms.filter((p) => !p.ok);
  const github = okPlatforms.find((p) => p.platform === "github");
  const badges = scoped.filter((p) => p.ok).flatMap((p) => p.badges.map((b) => ({ ...b, platform: p.platform })));
  const displayName = name || full.identity.name || "Your profile";

  return (
    <div className="space-y-4">
      {/* Identity + headline numbers */}
      <div className="grid gap-4 xl:grid-cols-[300px_1fr]">
        <section className="card min-w-0 p-5">
          <div className="flex items-center gap-3">
            {full.identity.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={full.identity.avatar} alt="" className="h-14 w-14 rounded-full border border-line object-cover" />
            ) : (
              <div className="grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-lg font-semibold">{displayName.slice(0, 1).toUpperCase()}</div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold">{displayName}</h1>
              <p className="text-xs text-ink-2" suppressHydrationWarning>
                Live stats · refreshed {new Date(full.generatedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
              </p>
            </div>
          </div>
          <ul className="mt-4 space-y-1.5 text-sm">
            {platforms.map((p) => (
              <li key={p.platform} className="flex items-center gap-2">
                <PlatformName id={p.platform} />
                <span className="truncate text-ink-3">@{p.handle}</span>
                {p.ok ? (
                  <CheckCircle2 size={14} className="ml-auto shrink-0 text-[var(--good-ink)]" aria-label="connected" />
                ) : (
                  <AlertTriangle size={14} className="ml-auto shrink-0 text-[var(--critical-ink)]" aria-label="error" />
                )}
                <a href={p.profileUrl} target="_blank" rel="noreferrer" className="text-ink-3 hover:text-ink" aria-label={`Open ${PLATFORM_BY_ID[p.platform].name} profile`}>
                  <ExternalLink size={13} />
                </a>
              </li>
            ))}
          </ul>
          {failed.length > 0 && (
            <div className="mt-3 rounded-lg bg-surface-2 p-2.5 text-xs text-ink-2">
              {failed.map((f) => (
                <div key={f.platform}>
                  <AlertTriangle size={12} className="mr-1 inline text-[var(--critical-ink)]" aria-hidden />
                  <strong>{PLATFORM_BY_ID[f.platform].name}:</strong> {f.error}
                </div>
              ))}
            </div>
          )}
          {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
        </section>

        <div className="grid min-w-0 gap-4">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6">
            <div className="card col-span-2 p-4 md:col-span-1 2xl:col-span-2">
              <div className="text-xs text-ink-2">Problems solved</div>
              <div className="mt-1 text-5xl font-semibold tracking-tight">{fmt(a.totalSolved)}</div>
              <div className="mt-1 text-xs text-ink-3">across {a.solvedByPlatform.length} platform{a.solvedByPlatform.length === 1 ? "" : "s"}</div>
            </div>
            <StatTile label="Active days" value={fmt(a.streaks.activeDays)} sub={`${a.streaks.last30} in the last 30`} />
            <StatTile label="Current streak" value={fmt(a.streaks.current)} sub={`max ${fmt(a.streaks.max)} days`} />
            <StatTile label="Rated contests" value={fmt(a.contests.length)} sub={a.contestsByPlatform.map((c) => `${PLATFORM_BY_ID[c.platform].name} ${c.count}`).join(" · ") || "none yet"} />
            <StatTile label="CodScore" value={<>{full.score.total}<span className="text-sm font-normal text-ink-3"> / 1000</span></>} sub="formula shown below" />
          </div>

          {/* Filter: scopes everything below */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by platform">
            {(["all", ...okPlatforms.map((p) => p.platform)] as const).map((id) => (
              <button
                key={id}
                role="tab"
                aria-selected={filter === id}
                onClick={() => setFilter(id)}
                className={`chip !py-1 ${filter === id ? "!border-accent !bg-accent-soft !text-ink" : "hover:text-ink"}`}
              >
                {id !== "all" && <PlatformDot id={id} />}
                {id === "all" ? "All platforms" : PLATFORM_BY_ID[id].name}
              </button>
            ))}
          </div>

          {a.insights.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {a.insights.slice(0, 4).map((i, n) => {
                const Icon = INSIGHT_ICON[i.kind];
                return (
                  <div key={n} className="card flex gap-3 p-3.5">
                    <Icon size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
                    <div>
                      <div className="text-sm font-medium">{i.title}</div>
                      <div className="text-xs text-ink-2">{i.detail}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Card
        title="Activity"
        action={
          a.devCalendar && Object.keys(full.devCalendar).length > 0 ? (
            <div className="flex gap-1">
              <button className={`chip ${heat === "coding" ? "!bg-accent-soft !text-ink" : ""}`} onClick={() => setHeat("coding")}>Problem solving</button>
              <button className={`chip ${heat === "dev" ? "!bg-accent-soft !text-ink" : ""}`} onClick={() => setHeat("dev")}>GitHub</button>
            </div>
          ) : undefined
        }
      >
        <Heatmap calendar={heat === "coding" ? a.calendar : full.devCalendar} unit={heat === "coding" ? "submissions" : "contributions"} />
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card title="Contest rating">
          <RatingChart contests={a.contests} />
        </Card>
        <Card title="Ratings">
          {a.ratings.length === 0 && <p className="text-sm text-ink-2">No rated contests on the selected platforms.</p>}
          <ul className="space-y-3">
            {a.ratings.map((r) => {
              const t = nextTier(r.platform, r.current);
              return (
                <li key={r.platform} className="rounded-lg border border-line p-3">
                  <div className="flex items-center text-sm">
                    <PlatformName id={r.platform} />
                    <span className="ml-auto text-xs text-ink-2">{r.title}</span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-semibold">{fmt(r.current)}</span>
                    <span className="text-xs text-ink-3">peak {fmt(r.max)}</span>
                  </div>
                  {t && (
                    <div className="mt-2 space-y-1">
                      <Meter value={r.current} max={t.at} label={`${PLATFORM_BY_ID[r.platform].name} progress to ${t.title}`} />
                      <div className="text-xs text-ink-2">+{t.gap} to {t.title}</div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Where your solves come from">
          <div className="space-y-5">
            <div>
              <div className="mb-2 text-xs text-ink-2">By platform</div>
              <SegmentedBar
                label="Solved by platform"
                parts={a.solvedByPlatform.map((s) => {
                  const slot = PLATFORMS.findIndex((p) => p.id === s.platform) + 1;
                  return { name: PLATFORM_BY_ID[s.platform].name, value: s.solved, color: platformColor(s.platform), ink: SERIES_INK(slot) };
                })}
              />
            </div>
            {a.difficulty.easy + a.difficulty.medium + a.difficulty.hard > 0 && (
              <div>
                <div className="mb-2 text-xs text-ink-2">By difficulty (LeetCode + GeeksforGeeks)</div>
                <SegmentedBar
                  label="Solved by difficulty"
                  parts={[
                    { name: "Easy", value: a.difficulty.easy, color: "var(--ord-1)", ink: "var(--ord-1-ink)" },
                    { name: "Medium", value: a.difficulty.medium, color: "var(--ord-2)", ink: "var(--ord-2-ink)" },
                    { name: "Hard", value: a.difficulty.hard, color: "var(--ord-3)", ink: "var(--ord-3-ink)" },
                  ]}
                />
              </div>
            )}
          </div>
        </Card>
        <Card title="CodScore breakdown" action={<span className="text-xs text-ink-2">transparent by design</span>}>
          <ul className="space-y-3">
            {full.score.parts.map((p) => (
              <li key={p.key}>
                <div className="mb-1 flex items-baseline text-sm">
                  <span>{p.label}</span>
                  <span className="ml-auto font-semibold tabular">{p.value}</span>
                  <span className="text-xs text-ink-3 tabular">&nbsp;/ {p.max}</span>
                </div>
                <Meter value={p.value} max={p.max} label={p.label} />
                <div className="mt-1 text-xs text-ink-3">{p.explain}</div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Topics solved">
          <BarList items={a.topics.map((t) => ({ name: t.name, count: t.count }))} />
        </Card>
        <Card title="Interview-core coverage" action={<span className="text-xs text-ink-2">solved / target</span>}>
          <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {a.coverage.map((c) => (
              <li key={c.topic}>
                <div className="mb-1 flex text-xs">
                  <span className="text-ink-2">{c.topic}</span>
                  <span className="ml-auto tabular">
                    <strong>{c.solved}</strong>
                    <span className="text-ink-3">/{c.target}</span>
                  </span>
                </div>
                <Meter value={c.solved} max={c.target} label={`${c.topic} coverage`} />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {(badges.length > 0 || github?.repos?.length) && (
        <div className="grid gap-4 xl:grid-cols-2">
          {badges.length > 0 && (
            <Card title={`Badges & achievements (${badges.length})`}>
              <ul className="flex flex-wrap gap-2">
                {badges.slice(0, 40).map((b, i) => (
                  <li key={i} className="chip !py-1" title={b.detail}>
                    {b.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={b.icon} alt="" className="h-4 w-4" loading="lazy" />
                    ) : (
                      <PlatformDot id={b.platform} />
                    )}
                    {b.name}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {github?.repos?.length ? (
            <Card title="Projects" action={<span className="text-xs text-ink-2">{fmt(Number(github.extras?.stars ?? 0))} stars · {fmt(Number(github.extras?.followers ?? 0))} followers</span>}>
              <ul className="grid gap-3 sm:grid-cols-2">
                {github.repos.map((r) => (
                  <li key={r.name} className="rounded-lg border border-line p-3">
                    <a href={r.url} target="_blank" rel="noreferrer" className="text-sm font-medium hover:underline">{r.name}</a>
                    {r.description && <p className="mt-1 line-clamp-2 text-xs text-ink-2">{r.description}</p>}
                    <div className="mt-2 flex gap-3 text-xs text-ink-3">
                      {r.language && <span>{r.language}</span>}
                      <span className="flex items-center gap-1"><Star size={12} aria-hidden />{fmt(r.stars)}</span>
                      <span className="flex items-center gap-1"><GitFork size={12} aria-hidden />{fmt(r.forks)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
