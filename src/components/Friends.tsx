"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownWideNarrow, ExternalLink, Trash2, UserPlus } from "lucide-react";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { aggregate, type Aggregate } from "@/lib/aggregate";
import { PLATFORM_BY_ID, PLATFORMS, sanitizeHandle } from "@/lib/platforms/meta";
import { hasAnyHandle, parseProfileParams, profileQuery, type ProfileConfig } from "@/lib/share";
import type { PlatformStats } from "@/lib/types";
import { PlatformDot } from "./PlatformDot";
import { PageHeader, fmt } from "./ui";

type SortKey = "score" | "solved" | "last30" | "streak" | "contests" | "rating";

const SORTS: { key: SortKey; label: string; get: (a: Aggregate) => number }[] = [
  { key: "score", label: "CodScore", get: (a) => a.score.total },
  { key: "solved", label: "Solved", get: (a) => a.totalSolved },
  { key: "last30", label: "Active (30d)", get: (a) => a.streaks.last30 },
  { key: "streak", label: "Streak", get: (a) => a.streaks.current },
  { key: "contests", label: "Contests", get: (a) => a.contests.length },
  { key: "rating", label: "Best rating", get: (a) => Math.max(0, ...a.ratings.map((r) => r.strength)) },
];

export function Friends() {
  const [me] = useLocalStorage<ProfileConfig>(STORAGE.profile, { handles: {} });
  const [friends, setFriends, hydrated] = useLocalStorage<ProfileConfig[]>(STORAGE.friends, []);
  const [results, setResults] = useState<Record<string, Aggregate | "loading" | "error">>({});
  const [sort, setSort] = useState<SortKey>("score");
  const [draft, setDraft] = useState<ProfileConfig>({ handles: {} });
  const [link, setLink] = useState("");

  // Identity is the set of handles, not the display name.
  const handlesKey = (c: ProfileConfig) => profileQuery({ handles: c.handles });
  const meQuery = hasAnyHandle(me.handles) ? handlesKey(me) : null;
  const people = useMemo(
    () => [...(hasAnyHandle(me.handles) ? [{ ...me, name: `${me.name || "You"} (you)` }] : []), ...friends.filter((f) => handlesKey(f) !== meQuery)],
    [me, friends, meQuery],
  );

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    (async () => {
      // Two at a time: friendly to the platforms we read from.
      const queue = people.map((p) => profileQuery(p)).filter((q) => !results[q]);
      const worker = async () => {
        while (queue.length && !cancelled) {
          const q = queue.shift()!;
          setResults((r) => ({ ...r, [q]: "loading" }));
          try {
            const res = await fetch(`/api/stats?${q}`);
            if (!res.ok) throw new Error();
            const json = (await res.json()) as { platforms: PlatformStats[] };
            setResults((r) => ({ ...r, [q]: aggregate(json.platforms) }));
          } catch {
            setResults((r) => ({ ...r, [q]: "error" }));
          }
        }
      };
      await Promise.all([worker(), worker()]);
    })();
    return () => {
      cancelled = true;
    };
  }, [people, hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  const sorter = SORTS.find((s) => s.key === sort)!;
  const rows = people
    .map((p) => ({ p, q: profileQuery(p), a: results[profileQuery(p)], isMe: handlesKey(p) === meQuery }))
    .sort((x, y) => (typeof y.a === "object" ? sorter.get(y.a) : -1) - (typeof x.a === "object" ? sorter.get(x.a) : -1));

  const addFriend = (cfg: ProfileConfig) => {
    if (!hasAnyHandle(cfg.handles)) return;
    setFriends((f) => [...f.filter((x) => handlesKey(x) !== handlesKey(cfg)), cfg]);
    setDraft({ handles: {} });
    setLink("");
  };

  return (
    <div>
      <PageHeader title="Friends leaderboard" sub="Compare live stats with friends, classmates or a study group. No accounts. Friends are saved in this browser only." />

      <div className="card mb-4 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-2">
              <th className="px-4 py-2.5 font-medium">#</th>
              <th className="px-2 py-2.5 font-medium">Name</th>
              {SORTS.map((s) => (
                <th key={s.key} className="px-2 py-2.5 text-right font-medium">
                  <button className={`inline-flex items-center gap-1 ${sort === s.key ? "text-ink" : "hover:text-ink"}`} onClick={() => setSort(s.key)} aria-pressed={sort === s.key}>
                    {sort === s.key && <ArrowDownWideNarrow size={12} aria-hidden />}
                    {s.label}
                  </button>
                </th>
              ))}
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="tabular">
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-ink-2">
                  Add yourself on the Connect page, then add friends below.
                </td>
              </tr>
            )}
            {rows.map(({ p, q, a, isMe }, i) => {
              const best = typeof a === "object" ? [...a.ratings].sort((x, y) => y.strength - x.strength)[0] : undefined;
              return (
                <tr key={q} className={`border-b border-line last:border-0 ${isMe ? "bg-accent-soft/50" : ""}`}>
                  <td className="px-4 py-2.5 text-ink-2">{typeof a === "object" ? i + 1 : "–"}</td>
                  <td className="px-2 py-2.5">
                    <a href={`/p?${q}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium hover:underline">
                      {p.name || Object.values(p.handles)[0]}
                      <ExternalLink size={11} className="text-ink-3" aria-hidden />
                    </a>
                    <div className="mt-0.5 flex gap-1">
                      {PLATFORMS.filter((m) => p.handles[m.id]).map((m) => (
                        <PlatformDot key={m.id} id={m.id} size={6} />
                      ))}
                    </div>
                  </td>
                  {typeof a !== "object" ? (
                    <td colSpan={6} className="px-2 py-2.5 text-right text-xs text-ink-3">
                      {a === "error" ? "couldn't load" : "loading…"}
                    </td>
                  ) : (
                    <>
                      <td className="px-2 py-2.5 text-right font-semibold">{a.score.total}</td>
                      <td className="px-2 py-2.5 text-right">{fmt(a.totalSolved)}</td>
                      <td className="px-2 py-2.5 text-right">{a.streaks.last30}</td>
                      <td className="px-2 py-2.5 text-right">{a.streaks.current}</td>
                      <td className="px-2 py-2.5 text-right">{a.contests.length}</td>
                      <td className="px-2 py-2.5 text-right">
                        {best ? (
                          <span className="inline-flex items-center gap-1.5">
                            <PlatformDot id={best.platform} /> {best.current}
                          </span>
                        ) : (
                          "–"
                        )}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-2.5 text-right">
                    {!isMe && (
                      <button className="text-ink-3 hover:text-ink" aria-label={`Remove ${p.name ?? "friend"}`} onClick={() => setFriends((f) => f.filter((x) => profileQuery(x) !== q))}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mb-6 text-xs text-ink-3">
        &quot;Best rating&quot; ranks by strength normalised across sites (a 1900 on Codeforces ≈ a 2150 on LeetCode), so friends on different platforms can be compared fairly.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <UserPlus size={15} aria-hidden /> Add a friend by handles
          </h2>
          <input className="input mt-3" placeholder="Name" value={draft.name ?? ""} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {PLATFORMS.map((m) => (
              <label key={m.id} className="flex items-center gap-2 text-xs">
                <span className="flex w-28 shrink-0 items-center gap-1.5 text-ink-2">
                  <PlatformDot id={m.id} /> {m.name}
                </span>
                <input
                  className="input !py-1"
                  value={draft.handles[m.id] ?? ""}
                  onChange={(e) => setDraft((d) => ({ ...d, handles: { ...d.handles, [m.id]: e.target.value } }))}
                  aria-label={`${m.name} handle`}
                />
              </label>
            ))}
          </div>
          <button
            className="btn btn-primary mt-3"
            onClick={() =>
              addFriend({
                name: draft.name?.trim() || undefined,
                handles: Object.fromEntries(PLATFORMS.map((m) => [m.id, sanitizeHandle(draft.handles[m.id]) ?? undefined]).filter(([, h]) => h)),
              })
            }
          >
            Add friend
          </button>
        </div>
        <div className="card p-5">
          <h2 className="text-sm font-semibold">…or paste their CodFollow link</h2>
          <p className="mt-1 text-xs text-ink-2">Anyone who shares their public profile link can be added in one step.</p>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                addFriend(parseProfileParams(new URL(link, window.location.origin).searchParams));
              } catch {
                /* invalid link */
              }
            }}
          >
            <input className="input" placeholder="https://…/p?name=…&cf=…" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Profile link" />
            <button className="btn shrink-0">Add</button>
          </form>
          <p className="mt-4 text-xs text-ink-3">
            Platforms supported: {PLATFORMS.map((m) => PLATFORM_BY_ID[m.id].name).join(", ")}.
          </p>
        </div>
      </div>
    </div>
  );
}
