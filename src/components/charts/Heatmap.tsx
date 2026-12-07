"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, todayKey } from "@/lib/dates";
import { useTooltip } from "./Tooltip";
import { useWidth } from "./useWidth";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const GAP = 3;

function levels(values: number[]): number[] {
  // Quantile thresholds over active days, so one huge day doesn't wash out the rest.
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (!sorted.length) return [1, 2, 3, 4];
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  return [q(0.25), q(0.5), q(0.75), q(0.9)];
}

function levelOf(v: number, t: number[]) {
  if (v <= 0) return 0;
  if (v <= t[0]) return 1;
  if (v <= t[1]) return 2;
  if (v <= t[2]) return 3;
  if (v <= t[3]) return 4;
  return 5;
}

export function Heatmap({ calendar, unit = "submissions" }: { calendar: Record<string, number>; unit?: string }) {
  const years = useMemo(() => {
    const ys = new Set(Object.keys(calendar).map((k) => k.slice(0, 4)));
    return [...ys].sort().reverse().slice(0, 6);
  }, [calendar]);
  const [range, setRange] = useState<string>("last");
  const [showTable, setShowTable] = useState(false);
  const { show, hide, node } = useTooltip();
  const [ref, containerWidth] = useWidth<HTMLDivElement>(720);
  const scroller = useRef<HTMLDivElement>(null);

  const { weeks, months, total, active, monthTotals } = useMemo(() => {
    const today = todayKey();
    const end = range === "last" ? today : `${range}-12-31` < today ? `${range}-12-31` : today;
    const startRaw = range === "last" ? addDays(today, -364) : `${range}-01-01`;
    const startDow = new Date(`${startRaw}T00:00:00Z`).getUTCDay();
    const start = addDays(startRaw, -startDow);
    const weeks: { key: string; v: number; inRange: boolean }[][] = [];
    const months: { col: number; label: string }[] = [];
    let total = 0;
    let active = 0;
    const monthTotals = new Map<string, number>();
    for (let col = 0; ; col++) {
      const week: { key: string; v: number; inRange: boolean }[] = [];
      for (let d = 0; d < 7; d++) {
        const key = addDays(start, col * 7 + d);
        const inRange = key >= startRaw && key <= end;
        const v = inRange ? calendar[key] ?? 0 : 0;
        if (inRange) {
          total += v;
          if (v > 0) active++;
          monthTotals.set(key.slice(0, 7), (monthTotals.get(key.slice(0, 7)) ?? 0) + v);
        }
        week.push({ key, v, inRange });
        if (key.endsWith("-01") && inRange) months.push({ col, label: MONTHS[Number(key.slice(5, 7)) - 1] });
      }
      weeks.push(week);
      if (addDays(start, col * 7 + 6) >= end) break;
    }
    return { weeks, months, total, active, monthTotals };
  }, [calendar, range]);

  // On narrow screens the grid scrolls; start at the most recent weeks.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [weeks, containerWidth, showTable]);

  const thresholds = useMemo(() => levels(weeks.flat().filter((c) => c.inRange).map((c) => c.v)), [weeks]);
  // Cells grow to fill the card, within readable bounds.
  const CELL = Math.max(9, Math.min(18, Math.floor(containerWidth / weeks.length) - GAP));
  const width = weeks.length * (CELL + GAP);
  const height = 7 * (CELL + GAP) + 18;

  return (
    <div ref={ref} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-2">
          <strong className="text-ink tabular">{total.toLocaleString("en-US")}</strong> {unit} ·{" "}
          <strong className="text-ink tabular">{active}</strong> active days
        </span>
        <div className="ml-auto flex items-center gap-2">
          <select className="input !w-auto !py-1" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Heatmap range">
            <option value="last">Last 12 months</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button className="btn !py-1 text-xs" onClick={() => setShowTable((s) => !s)}>
            {showTable ? "Chart" : "Table"}
          </button>
        </div>
      </div>
      {showTable ? (
        <table className="w-full text-sm tabular">
          <thead>
            <tr className="text-left text-ink-2">
              <th className="py-1 font-medium">Month</th>
              <th className="py-1 text-right font-medium">{unit}</th>
            </tr>
          </thead>
          <tbody>
            {[...monthTotals.entries()].map(([m, v]) => (
              <tr key={m} className="border-t border-line">
                <td className="py-1">{MONTHS[Number(m.slice(5, 7)) - 1]} {m.slice(0, 4)}</td>
                <td className="py-1 text-right">{v.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div ref={scroller} className="overflow-x-auto pb-1">
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`Activity heatmap: ${total} ${unit} over ${active} active days`}
            onPointerLeave={hide}
          >
            {months.map((m, i) =>
              i > 0 && m.col - months[i - 1].col < 3 ? null : (
                <text key={`${m.label}-${m.col}`} x={m.col * (CELL + GAP)} y={10} fontSize={10} fill="var(--text-2)">
                  {m.label}
                </text>
              ),
            )}
            {weeks.map((week, col) =>
              week.map((c, row) =>
                c.inRange ? (
                  <rect
                    key={c.key}
                    x={col * (CELL + GAP)}
                    y={18 + row * (CELL + GAP)}
                    width={CELL}
                    height={CELL}
                    rx={2.5}
                    fill={`var(--seq-${levelOf(c.v, thresholds)})`}
                    tabIndex={-1}
                    onPointerMove={(e) =>
                      show(
                        e.clientX,
                        e.clientY,
                        <span>
                          <strong className="tabular">{c.v}</strong>{" "}
                          <span className="text-ink-2">
                            {unit} ·{" "}
                            {new Date(`${c.key}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}
                          </span>
                        </span>,
                      )
                    }
                  />
                ) : null,
              ),
            )}
          </svg>
          <div className="mt-2 flex items-center justify-end gap-1 text-xs text-ink-2">
            Less
            {[0, 1, 2, 3, 4, 5].map((l) => (
              <span key={l} style={{ background: `var(--seq-${l})`, width: 10, height: 10, borderRadius: 2 }} />
            ))}
            More
          </div>
        </div>
      )}
      {node}
    </div>
  );
}
