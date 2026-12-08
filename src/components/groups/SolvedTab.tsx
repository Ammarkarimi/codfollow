"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Search } from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import type { SheetSummary } from "@/data/sheets";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useSheetProgress } from "@/hooks/useSheetProgress";
import { timeAgo } from "@/lib/groups/client";
import type { EverythingMatrix, GroupDetail, GroupMember, SheetMatrix, SolvedRow, SolveSource } from "@/lib/groups/types";
import { ErrorNote, firstName, Initials, SourcesNote, Spinner, useApiGet } from "./shared";

type Mode = "sheet" | "everything";
type Filter = "all" | "recommend" | "todo" | "mine";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "recommend", label: "Solved by friends, not me" },
  { id: "todo", label: "Not solved by me" },
  { id: "mine", label: "Solved by me" },
];

const DAYS = [7, 30, 90, 365];
const SOURCE_LABEL: Record<SolveSource, string> = { codfollow: "ticked in CodFollow", codeforces: "accepted on Codeforces", leetcode: "accepted on LeetCode" };

interface Vm {
  row: SolvedRow;
  section?: string;
  meTicked: boolean;
  meExternal: SolveSource[];
  meSolved: boolean;
  count: number;
}

export function SolvedTab({ detail, sheets }: { detail: GroupDetail; sheets: SheetSummary[] }) {
  const groupId = detail.group.id;
  const me = detail.me;
  const [prefs, setPrefs] = useLocalStorage<{ mode: Mode; sheetId: string; days: number }>(`cf:group-view:${groupId}`, { mode: "sheet", sheetId: sheets[0]?.id ?? "", days: 30 });
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const sheetId = sheets.some((s) => s.id === prefs.sheetId) ? prefs.sheetId : (sheets[0]?.id ?? "");
  const isSheet = prefs.mode === "sheet";
  const path = isSheet ? (sheetId ? `/api/groups/${groupId}/sheet/${encodeURIComponent(sheetId)}` : null) : `/api/groups/${groupId}/solved?days=${prefs.days}`;
  const { data, error, loading, reload } = useApiGet<SheetMatrix | EverythingMatrix>(path);
  const { done, toggle, hydrated } = useSheetProgress(sheetId || "none");

  // Public profiles that were still loading: look again a few times.
  const pending = data?.sources.filter((s) => s.state === "pending").length ?? 0;
  const retries = useRef(0);
  useEffect(() => {
    retries.current = 0;
  }, [path]);
  useEffect(() => {
    if (!pending || retries.current >= 6) return;
    const t = setTimeout(() => {
      retries.current++;
      void reload();
    }, 5000);
    return () => clearTimeout(t);
  }, [data, pending, reload]);

  // You first, then this week's most active.
  const columns = useMemo(() => {
    const pts = new Map(detail.stats.map((s) => [s.userId, s.weekPoints]));
    return [...detail.members].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : (pts.get(b.id) ?? 0) - (pts.get(a.id) ?? 0)));
  }, [detail.members, detail.stats, me]);

  const sections = useMemo(() => {
    const vm = (row: SolvedRow, section?: string): Vm => {
      const mine = row.solvers.find((s) => s.userId === me);
      const meExternal = mine?.sources.filter((s) => s !== "codfollow") ?? [];
      const localKnown = isSheet && hydrated && row.url in done;
      const meTicked = localKnown ? !!done[row.url] : !!mine?.sources.includes("codfollow");
      const meSolved = meTicked || meExternal.length > 0;
      return { row, section, meTicked, meExternal, meSolved, count: row.solvers.filter((s) => s.userId !== me).length + (meSolved ? 1 : 0) };
    };
    if (!data) return [];
    if ("sheet" in data) return data.sheet.sections.map((s) => ({ name: s.name, rows: s.rows.map((r) => vm(r, s.name)) }));
    return [{ name: "", rows: data.rows.map((r) => vm(r)) }];
  }, [data, done, hydrated, isSheet, me]);

  const all = sections.flatMap((s) => s.rows);
  const counts: Record<Filter, number> = {
    all: all.length,
    recommend: all.filter((v) => !v.meSolved && v.count > 0).length,
    todo: all.filter((v) => !v.meSolved).length,
    mine: all.filter((v) => v.meSolved).length,
  };
  const needle = q.trim().toLowerCase();
  const keep = (v: Vm) =>
    (!needle || v.row.title.toLowerCase().includes(needle)) &&
    (filter === "all" || (filter === "recommend" && !v.meSolved && v.count > 0) || (filter === "todo" && !v.meSolved) || (filter === "mine" && v.meSolved));
  // Recommendations read best as one list, most-solved first.
  const shown =
    filter === "recommend"
      ? [{ name: "", rows: all.filter(keep).sort((a, b) => b.count - a.count || (b.row.lastAt ?? "").localeCompare(a.row.lastAt ?? "")) }]
      : sections.map((s) => ({ ...s, rows: s.rows.filter(keep) })).filter((s) => s.rows.length);
  const coverage = all.filter((v) => v.count > 0).length;
  const categories = [...new Set(sheets.map((s) => s.category ?? "Other"))];

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-line p-0.5 text-xs" role="group" aria-label="What to compare">
            {(["sheet", "everything"] as const).map((m) => (
              <button
                key={m}
                aria-pressed={prefs.mode === m}
                onClick={() => setPrefs((p) => ({ ...p, mode: m }))}
                className={`rounded-md px-2.5 py-1 ${prefs.mode === m ? "bg-accent-soft font-medium text-ink" : "text-ink-2 hover:text-ink"}`}
              >
                {m === "sheet" ? "A sheet" : "Everything recent"}
              </button>
            ))}
          </div>
          {isSheet ? (
            <select className="input !w-auto max-w-full !py-1" value={sheetId} onChange={(e) => setPrefs((p) => ({ ...p, sheetId: e.target.value }))} aria-label="Sheet">
              {categories.map((c) => (
                <optgroup key={c} label={c}>
                  {sheets
                    .filter((s) => (s.category ?? "Other") === c)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.total})
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          ) : (
            <select className="input !w-auto !py-1" value={prefs.days} onChange={(e) => setPrefs((p) => ({ ...p, days: Number(e.target.value) }))} aria-label="Time window">
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  Solved in the last {d === 365 ? "year" : `${d} days`}
                </option>
              ))}
            </select>
          )}
          <label className="relative ml-auto w-full sm:w-56">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
            <input className="input !py-1 !pl-8" placeholder="Find a problem" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a problem" />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
          {FILTERS.map((f) => (
            <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`chip ${filter === f.id ? "!border-[var(--accent)] !bg-accent-soft !text-ink" : "hover:text-ink"}`}>
              {f.label} <span className="tabular text-ink-3">{data ? counts[f.id] : ""}</span>
            </button>
          ))}
        </div>
        {data && <SourcesNote sources={data.sources} members={detail.members} loading={loading} onRefresh={reload} />}
      </div>

      {data && isSheet && all.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Summary label="You've solved" value={counts.mine} total={all.length} />
          <Summary label="Solved by someone in the group" value={coverage} total={all.length} />
          <button className="card p-4 text-left transition-colors hover:border-[var(--accent)]" onClick={() => setFilter("recommend")}>
            <div className="text-xs text-ink-2">Friends solved, you haven&apos;t</div>
            <div className="mt-1 text-2xl font-semibold tabular">{counts.recommend}</div>
            <div className="mt-0.5 text-xs text-accent">Show recommendations →</div>
          </button>
        </div>
      )}

      {error && !data ? (
        <ErrorNote error={error.message} onRetry={reload} />
      ) : !data ? (
        <div className="card p-6">
          <Spinner label="Loading who solved what" />
        </div>
      ) : !shown.length ? (
        <div className="card p-8 text-center text-sm text-ink-2">
          {filter === "recommend"
            ? "No recommendations here yet: nobody has solved a problem you haven't. Try another sheet or Everything recent."
            : !isSheet && !all.length
              ? "No solves in this window yet. Tick problems in a sheet, solve in the arena, or add Codeforces/LeetCode handles on Connect profiles."
              : "Nothing matches."}
        </div>
      ) : (
        <div className="card max-h-[75vh] overflow-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-2">
                <th className="sticky left-0 top-0 z-20 min-w-[220px] border-b border-line bg-surface px-4 py-2 font-medium">Problem</th>
                <th className="sticky top-0 z-10 border-b border-line bg-surface px-2 py-2 text-right font-medium">Solved by</th>
                {columns.map((m) => (
                  <th key={m.id} scope="col" title={m.name} className="sticky top-0 z-10 border-b border-line bg-surface px-1 py-2 text-center font-medium">
                    <span className="flex flex-col items-center gap-0.5">
                      <Initials name={m.name} size={22} highlight={m.id === me} />
                      <span className="block max-w-[4.5rem] truncate text-[11px]">{m.id === me ? "You" : firstName(m.name)}</span>
                    </span>
                  </th>
                ))}
                <th className="sticky top-0 z-10 border-b border-line bg-surface px-3 py-2">
                  <span className="sr-only">Open problem</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((sec) => (
                <SectionRows key={sec.name || "all"} name={sec.name} rows={sec.rows} columns={columns} me={me} isSheet={isSheet} flat={filter === "recommend"} onTick={(r) => toggle({ url: r.url, title: r.title, difficulty: r.difficulty }, true)} />
              ))}
            </tbody>
          </table>
          {!isSheet && (data as EverythingMatrix).truncated && <p className="px-4 py-3 text-xs text-ink-3">Showing the 300 most-solved problems.</p>}
        </div>
      )}
    </div>
  );
}

function Summary({ label, value, total }: { label: string; value: number; total: number }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-ink-2">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular">
        {value}
        <span className="text-sm font-normal text-ink-3"> / {total}</span>
      </div>
      <div className="mt-2">
        <Meter value={value} max={Math.max(1, total)} label={label} />
      </div>
    </div>
  );
}

function SectionRows({
  name,
  rows,
  columns,
  me,
  isSheet,
  flat,
  onTick,
}: {
  name: string;
  rows: Vm[];
  columns: GroupMember[];
  me: string;
  isSheet: boolean;
  flat: boolean;
  onTick: (r: SolvedRow) => void;
}) {
  const nameOf = new Map(columns.map((m) => [m.id, m.name]));
  return (
    <>
      {name && !flat && (
        <tr>
          <th colSpan={columns.length + 3} scope="colgroup" className="sticky left-0 border-b border-line bg-surface-2 px-4 py-1.5 text-left text-xs font-semibold text-ink-2">
            {name}
            <span className="ml-2 font-normal text-ink-3 tabular">
              {rows.filter((v) => v.meSolved).length}/{rows.length} by you
            </span>
          </th>
        </tr>
      )}
      {rows.map((v) => {
        const internal = v.row.url.startsWith("/");
        const linkProps = internal ? {} : { target: "_blank", rel: "noreferrer" };
        const solverById = new Map(v.row.solvers.map((s) => [s.userId, s]));
        return (
          <tr key={v.row.key} className="group">
            <td className="sticky left-0 z-[1] border-b border-line bg-surface px-4 py-2 group-hover:bg-surface-2">
              <div className="flex items-center gap-2">
                <a href={v.row.url} {...linkProps} className={`min-w-0 truncate hover:underline ${v.meSolved && !flat ? "text-ink-2" : ""}`} title={v.row.title}>
                  {v.row.title}
                </a>
                {v.row.difficulty && <span className="chip shrink-0 !py-0">{v.row.difficulty}</span>}
              </div>
              {flat && v.section && <div className="mt-0.5 text-xs text-ink-3">{v.section}</div>}
            </td>
            <td className="border-b border-line px-2 py-2 text-right text-xs text-ink-2 tabular group-hover:bg-surface-2">
              <span className="sr-only">Solved by </span>
              {v.count}
              <span className="sr-only"> of {columns.length}</span>
            </td>
            {columns.map((m) => {
              if (m.id === me) {
                const how = v.meExternal.map((s) => SOURCE_LABEL[s]).join(", ");
                return (
                  <td key={m.id} className="border-b border-line bg-accent-soft/40 px-1 py-2 text-center group-hover:bg-surface-2">
                    <span className="inline-flex items-center gap-1">
                      {isSheet ? (
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[var(--accent)]"
                          checked={v.meTicked}
                          onChange={() => onTick(v.row)}
                          aria-label={`Mark ${v.row.title} solved`}
                          title={how ? `Also ${how}` : "Tick when solved"}
                        />
                      ) : v.meSolved ? (
                        <SolvedMark title={`You: ${describe(solverById.get(me)!)}`} />
                      ) : (
                        <NotSolved />
                      )}
                      {isSheet && v.meExternal.length > 0 && !v.meTicked && <SolvedMark title={`You: ${how}`} small />}
                    </span>
                  </td>
                );
              }
              const s = solverById.get(m.id);
              return (
                <td key={m.id} className="border-b border-line px-1 py-2 text-center group-hover:bg-surface-2">
                  {s ? <SolvedMark title={`${nameOf.get(m.id)}: ${describe(s)}`} /> : <NotSolved />}
                </td>
              );
            })}
            <td className="border-b border-line px-3 py-1.5 text-right group-hover:bg-surface-2">
              <a href={v.row.url} {...linkProps} className="btn !px-2 !py-1 text-xs whitespace-nowrap">
                Solve {!internal && <ExternalLink size={11} aria-hidden />}
              </a>
            </td>
          </tr>
        );
      })}
    </>
  );
}

function describe(s: { at?: string; sources: SolveSource[] }) {
  return `${s.sources.map((x) => SOURCE_LABEL[x]).join(", ")}${s.at ? ` · ${timeAgo(s.at)}` : ""}`;
}

function SolvedMark({ title, small = false }: { title: string; small?: boolean }) {
  return (
    <span title={title} className="inline-flex text-accent">
      <Check size={small ? 12 : 16} strokeWidth={2.5} aria-hidden />
      <span className="sr-only">solved ({title})</span>
    </span>
  );
}

function NotSolved() {
  return (
    <span className="text-ink-3" aria-hidden={false}>
      <span aria-hidden>·</span>
      <span className="sr-only">not solved</span>
    </span>
  );
}
