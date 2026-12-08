"use client";

import { useMemo, useState } from "react";
import { Crown, ExternalLink, Flame } from "lucide-react";
import { Card } from "@/components/ui";
import { timeAgo } from "@/lib/groups/client";
import { POINTS } from "@/lib/groups/points";
import type { FeedItem, GroupDetail, GroupMember } from "@/lib/groups/types";
import { HandleDots, Initials } from "./shared";

export function OverviewTab({ detail }: { detail: GroupDetail }) {
  const [range, setRange] = useState<"week" | "all">("week");
  const byId = useMemo(() => new Map(detail.members.map((m) => [m.id, m])), [detail.members]);
  const stats = useMemo(() => new Map(detail.stats.map((s) => [s.userId, s])), [detail.stats]);
  const order = new Map(detail.members.map((m, i) => [m.id, i]));
  const board = [...detail.stats].sort((a, b) =>
    range === "week"
      ? b.weekPoints - a.weekPoints || b.weekSolves - a.weekSolves || order.get(a.userId)! - order.get(b.userId)!
      : b.allTimePoints - a.allTimePoints || b.totalSolves - a.totalSolves || order.get(a.userId)! - order.get(b.userId)!,
  );
  const weekLabel = new Date(detail.weekStart).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <div className="grid gap-4 xl:grid-cols-5">
      <div className="flex min-w-0 flex-col gap-4 xl:col-span-3">
        <Card
          title="Leaderboard"
          action={
            <div className="inline-flex rounded-lg border border-line p-0.5 text-xs" role="group" aria-label="Leaderboard range">
              {(["week", "all"] as const).map((r) => (
                <button key={r} aria-pressed={range === r} onClick={() => setRange(r)} className={`rounded-md px-2.5 py-1 ${range === r ? "bg-accent-soft font-medium text-ink" : "text-ink-2 hover:text-ink"}`}>
                  {r === "week" ? "This week" : "All time"}
                </button>
              ))}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-2">
                  <th className="py-2 pr-2 font-medium">#</th>
                  <th className="px-2 py-2 font-medium">Member</th>
                  <th className="px-2 py-2 text-right font-medium">Points</th>
                  <th className="px-2 py-2 text-right font-medium">Solves</th>
                  <th className="py-2 pl-2 text-right font-medium">Streak</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {board.map((s, i) => {
                  const m = byId.get(s.userId);
                  if (!m) return null;
                  const me = m.id === detail.me;
                  const pts = range === "week" ? s.weekPoints : s.allTimePoints;
                  const solves = range === "week" ? s.weekSolves : s.totalSolves;
                  return (
                    <tr key={s.userId} className={`border-b border-line last:border-0 ${me ? "bg-accent-soft/50" : ""}`}>
                      <td className="py-2 pr-2 text-ink-2">{pts > 0 ? i + 1 : "–"}</td>
                      <td className="px-2 py-2">
                        <span className="inline-flex items-center gap-2">
                          <Initials name={m.name} size={22} highlight={me} />
                          <span className="font-medium">{m.name}</span>
                          {me && <span className="text-xs text-ink-3">(you)</span>}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right font-semibold">{pts}</td>
                      <td className="px-2 py-2 text-right">{solves}</td>
                      <td className="py-2 pl-2 text-right">{s.streak > 0 ? `${s.streak}d` : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ink-3">
            {range === "week" ? `Week of ${weekLabel} (Monday, UTC). ` : ""}Points: arena solve {POINTS.arena.easy}/{POINTS.arena.medium}/{POINTS.arena.hard} by difficulty · sheet tick{" "}
            {POINTS.sheetTick} · daily challenge {POINTS.daily}. Each problem counts once.
          </p>
        </Card>

        <Card title="Members">
          <ul className="divide-y divide-[var(--border)]">
            {detail.members.map((m) => {
              const s = stats.get(m.id);
              const me = m.id === detail.me;
              return (
                <li key={m.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <Initials name={m.name} highlight={me} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{m.name}</span>
                      {me && <span className="text-xs text-ink-3">(you)</span>}
                      {m.role === "owner" && (
                        <span className="chip !py-0">
                          <Crown size={11} aria-hidden /> Owner
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-3">
                      <HandleDots handles={m.handles} />
                      {s?.lastActiveAt ? `active ${timeAgo(s.lastActiveAt)}` : "no activity synced yet"}
                    </div>
                  </div>
                  <div className="ml-auto text-right text-xs text-ink-2 tabular">
                    <div>
                      <span className="font-semibold text-ink">{s?.weekSolves ?? 0}</span> this week
                    </div>
                    <div className="mt-0.5 inline-flex items-center gap-1">
                      <Flame size={12} aria-hidden /> {s?.streak ?? 0}-day streak
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card title="Activity" className="xl:col-span-2">
        <Feed items={detail.feed} byId={byId} me={detail.me} />
      </Card>
    </div>
  );
}

function verb(item: FeedItem): string {
  switch (item.kind) {
    case "arena_solve":
      return "solved";
    case "daily_done":
      return "finished the daily challenge";
    case "mock_done":
      return "finished a mock interview";
    case "external":
      return "solved";
    default:
      return "solved";
  }
}

function where(item: FeedItem): string {
  if (item.kind === "arena_solve") return " in the arena";
  if (item.source === "leetcode") return " on LeetCode";
  if (item.source === "codeforces") return " on Codeforces";
  return "";
}

function Feed({ items, byId, me }: { items: FeedItem[]; byId: Map<string, GroupMember>; me: string }) {
  if (!items.length)
    return <p className="py-6 text-center text-sm text-ink-2">Nothing yet. Tick a problem in any sheet or solve one in the arena and it shows up here for everyone.</p>;
  return (
    <ul className="flex flex-col gap-3" aria-live="polite">
      {items.map((it, i) => {
        const m = byId.get(it.userId);
        const name = it.userId === me ? "You" : (m?.name ?? "Former member");
        const isMock = it.kind === "mock_done";
        const score = isMock && typeof it.meta?.solved === "number" && typeof it.meta?.total === "number" ? ` (${it.meta.solved}/${it.meta.total})` : "";
        const internal = it.url.startsWith("/");
        return (
          <li key={`${it.userId}-${it.at}-${i}`} className="flex gap-2.5 text-sm">
            <Initials name={m?.name ?? "?"} size={22} highlight={it.userId === me} />
            <div className="min-w-0">
              <span className="font-medium">{name}</span> {verb(it)}
              {score}
              {!isMock && (
                <>
                  {" "}
                  <a href={it.url} {...(internal ? {} : { target: "_blank", rel: "noreferrer" })} className="inline-flex items-center gap-0.5 hover:underline">
                    {it.title}
                    {!internal && <ExternalLink size={11} className="text-ink-3" aria-hidden />}
                  </a>
                </>
              )}
              {where(it)}
              <div className="text-xs text-ink-3">{timeAgo(it.at)}</div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
