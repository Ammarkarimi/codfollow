"use client";

import { useState } from "react";
import { TipRow, useTooltip } from "@/components/charts/Tooltip";
import { useWidth } from "@/components/charts/useWidth";
import { MONTHS } from "@/lib/gamification";

export interface MonthDatum {
  month: number;
  problems: number;
  xp: number;
  activeDays: number;
}

/** Clean ticks (1/2/5 × 10^k) with at most four steps above zero. */
function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const s = Math.max(1, step);
  const top = Math.ceil(max / s) * s;
  return Array.from({ length: top / s + 1 }, (_, i) => i * s);
}

/** Column with a 4px rounded data end, square at the baseline. */
function columnPath(x: number, y: number, w: number, base: number) {
  const h = base - y;
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

/** Problems solved per month: one series, one hue, the busiest month labelled; tooltip and table carry the rest. */
export function MonthlyColumns({ months, year }: { months: MonthDatum[]; year: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const { show, hide, node } = useTooltip();

  const H = 200;
  const pad = { top: 18, right: 6, bottom: 22, left: 34 };
  const plotW = Math.max(100, width - pad.left - pad.right);
  const plotH = H - pad.top - pad.bottom;
  const band = plotW / 12;
  const colW = Math.min(24, band * 0.6);
  const max = Math.max(0, ...months.map((m) => m.problems));
  const ticks = niceTicks(max);
  const yMax = ticks.at(-1)!;
  const y = (v: number) => pad.top + plotH - (v / yMax) * plotH;
  const base = pad.top + plotH;
  const peak = max > 0 ? months.findIndex((m) => m.problems === max) : -1;
  const short = width < 520;

  const tip = (m: MonthDatum) => (
    <div>
      <div className="mb-0.5 text-ink-2">
        {MONTHS[m.month]} {year}
      </div>
      <TipRow color="var(--series-1)" line={false} value={m.problems.toLocaleString("en-US")} label={m.problems === 1 ? "problem solved" : "problems solved"} />
      <TipRow value={m.xp.toLocaleString("en-US")} label="XP" />
      <TipRow value={m.activeDays} label={m.activeDays === 1 ? "active day" : "active days"} />
    </div>
  );

  return (
    <div ref={ref} className="min-w-0">
      <div className="mb-2 flex items-center gap-2 text-sm">
        <span className="text-ink-2">Problems solved per month</span>
        <button className="btn ml-auto !py-1 text-xs" onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? "Chart" : "Table"}
        </button>
      </div>
      {table ? (
        <table className="w-full text-sm tabular">
          <thead>
            <tr className="text-left text-ink-2">
              <th className="py-1 font-medium">Month</th>
              <th className="py-1 text-right font-medium">Problems</th>
              <th className="py-1 text-right font-medium">XP</th>
              <th className="py-1 text-right font-medium">Active days</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month} className="border-t border-line">
                <td className="py-1">{MONTHS[m.month]}</td>
                <td className="py-1 text-right">{m.problems.toLocaleString("en-US")}</td>
                <td className="py-1 text-right">{m.xp.toLocaleString("en-US")}</td>
                <td className="py-1 text-right">{m.activeDays}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <svg
          width={width}
          height={H}
          // A group, not one image: each month column below is focusable and announces its own numbers.
          role="group"
          aria-label={`Problems solved per month in ${year}: ${months.map((m) => `${MONTHS[m.month]} ${m.problems}`).join(", ")}`}
          onPointerLeave={() => {
            hide();
            setHover(null);
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={pad.left + plotW} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={pad.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-2)" className="tabular">
                {t.toLocaleString("en-US")}
              </text>
            </g>
          ))}
          {months.map((m, i) => {
            const x = pad.left + band * i + (band - colW) / 2;
            return (
              <g key={m.month}>
                <path d={columnPath(x, y(m.problems), colW, base)} fill="var(--series-1)" fillOpacity={hover === null || hover === i ? 1 : 0.55} />
                {i === peak && (
                  <text x={x + colW / 2} y={y(m.problems) - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--text)" className="tabular">
                    {m.problems.toLocaleString("en-US")}
                  </text>
                )}
                <text x={pad.left + band * i + band / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--text-2)">
                  {short ? MONTHS[m.month][0] : MONTHS[m.month].slice(0, 3)}
                </text>
                {/* The whole month band is the hit target, not just the painted column. */}
                <rect
                  x={pad.left + band * i}
                  y={pad.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  role="img"
                  aria-label={`${MONTHS[m.month]}: ${m.problems} problems, ${m.xp} XP, ${m.activeDays} active days`}
                  onPointerMove={(e) => {
                    setHover(i);
                    show(e.clientX, e.clientY, tip(m));
                  }}
                  onFocus={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setHover(i);
                    show(r.left + r.width / 2, r.top + r.height / 2, tip(m));
                  }}
                  onBlur={() => {
                    setHover(null);
                    hide();
                  }}
                />
              </g>
            );
          })}
        </svg>
      )}
      {node}
    </div>
  );
}
