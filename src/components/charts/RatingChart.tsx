"use client";

import { useMemo, useState } from "react";
import { PLATFORM_BY_ID, PLATFORMS, platformColor } from "@/lib/platforms/meta";
import type { ContestEntry, PlatformId } from "@/lib/types";
import { TipRow, useTooltip } from "./Tooltip";
import { useWidth } from "./useWidth";

const H = 260;
const PAD = { top: 16, right: 124, bottom: 28, left: 44 };

function niceTicks(min: number, max: number, count = 5): number[] {
  const span = Math.max(1, max - min);
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v));
  return out;
}

/** Rating history, one line per platform, on one shared rating axis. */
export function RatingChart({ contests }: { contests: ContestEntry[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [showTable, setShowTable] = useState(false);
  const { show, hide, node } = useTooltip();
  const [hoverX, setHoverX] = useState<number | null>(null);

  const series = useMemo(() => {
    const by = new Map<PlatformId, { t: number; r: number; c: ContestEntry }[]>();
    for (const c of contests) {
      const arr = by.get(c.platform) ?? [];
      arr.push({ t: new Date(c.date).getTime(), r: c.rating, c });
      by.set(c.platform, arr);
    }
    return PLATFORMS.filter((p) => by.has(p.id)).map((p) => ({ platform: p.id, points: by.get(p.id)!.sort((a, b) => a.t - b.t) }));
  }, [contests]);

  if (!series.length) return <p className="py-10 text-center text-sm text-ink-2">No rated contests yet. Join one from the contest calendar.</p>;

  const all = series.flatMap((s) => s.points);
  const t0 = Math.min(...all.map((p) => p.t));
  const t1 = Math.max(...all.map((p) => p.t));
  const ticksY = niceTicks(Math.min(...all.map((p) => p.r)), Math.max(...all.map((p) => p.r)));
  const yMin = ticksY[0];
  const yMax = ticksY[ticksY.length - 1];
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + (t1 === t0 ? innerW / 2 : ((t - t0) / (t1 - t0)) * innerW);
  const y = (r: number) => PAD.top + (1 - (r - yMin) / Math.max(1, yMax - yMin)) * innerH;

  const y0 = new Date(t0).getUTCFullYear();
  const y1 = new Date(t1).getUTCFullYear();
  const yearStep = Math.max(1, Math.ceil((y1 - y0 + 1) / Math.max(2, Math.floor(innerW / 70))));
  const ticksX: number[] = [];
  for (let yr = y0 + 1; yr <= y1; yr += yearStep) ticksX.push(Date.UTC(yr, 0, 1));

  // Rating in effect at time t for a series (step semantics).
  const at = (pts: { t: number; r: number; c: ContestEntry }[], t: number) => {
    let last: (typeof pts)[number] | undefined;
    for (const p of pts) if (p.t <= t) last = p;
    return last;
  };

  // Direct end labels only when they don't collide; otherwise the legend carries identity.
  const ends = series.map((s) => ({ platform: s.platform, y: y(s.points[s.points.length - 1].r), r: s.points[s.points.length - 1].r }));
  const sortedEnds = [...ends].sort((a, b) => a.y - b.y);
  const collide = sortedEnds.some((e, i) => i > 0 && e.y - sortedEnds[i - 1].y < 14);
  const directLabels = series.length <= 4 && !collide;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    // Snap to the nearest contest across all series.
    let best = all[0];
    for (const p of all) if (Math.abs(x(p.t) - px) < Math.abs(x(best.t) - px)) best = p;
    setHoverX(best.t);
    show(
      e.clientX,
      e.clientY,
      <div>
        <div className="mb-1 text-ink-2">
          {new Date(best.t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {best.c.name}
          {best.c.rank ? ` · rank ${best.c.rank.toLocaleString("en-US")}` : ""}
        </div>
        {series.map((s) => {
          const p = at(s.points, best.t);
          return p ? <TipRow key={s.platform} color={platformColor(s.platform)} value={p.r} label={PLATFORM_BY_ID[s.platform].name} /> : null;
        })}
      </div>,
    );
  };

  return (
    <div ref={ref} className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
        {series.length > 1 &&
          series.map((s) => (
            <span key={s.platform} className="flex items-center gap-1.5">
              <span aria-hidden style={{ background: platformColor(s.platform), width: 14, height: 2, borderRadius: 1 }} />
              {PLATFORM_BY_ID[s.platform].name}
            </span>
          ))}
        <button className="btn ml-auto !py-1 text-xs" onClick={() => setShowTable((v) => !v)}>
          {showTable ? "Chart" : "Table"}
        </button>
      </div>
      {showTable ? (
        <div className="max-h-[260px] overflow-auto">
          <table className="w-full text-sm tabular">
            <thead className="sticky top-0 bg-surface">
              <tr className="text-left text-ink-2">
                <th className="py-1 font-medium">Date</th>
                <th className="py-1 font-medium">Contest</th>
                <th className="py-1 text-right font-medium">Rank</th>
                <th className="py-1 text-right font-medium">Rating</th>
              </tr>
            </thead>
            <tbody>
              {[...contests].reverse().map((c, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="py-1 pr-2 whitespace-nowrap">{c.date.slice(0, 10)}</td>
                  <td className="py-1 pr-2">
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: platformColor(c.platform) }} aria-hidden />
                    {c.name}
                  </td>
                  <td className="py-1 text-right">{c.rank?.toLocaleString("en-US") ?? "—"}</td>
                  <td className="py-1 text-right">{c.rating}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <svg width={width} height={H} role="img" aria-label={`Contest rating history across ${series.length} platforms`}>
          {ticksY.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--grid)" strokeWidth={1} />
              <text x={PAD.left - 8} y={y(v) + 3} fontSize={10} textAnchor="end" fill="var(--text-2)" className="tabular">
                {v.toLocaleString("en-US")}
              </text>
            </g>
          ))}
          <line x1={PAD.left} x2={width - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke="var(--axis)" />
          {ticksX.map((t) => (
            <text key={t} x={x(t)} y={H - 10} fontSize={10} textAnchor="middle" fill="var(--text-2)">
              {new Date(t).getUTCFullYear()}
            </text>
          ))}
          {series.map((s) => {
            const d = s.points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.r).toFixed(1)}`).join("");
            const last = s.points[s.points.length - 1];
            return (
              <g key={s.platform}>
                <path d={d} fill="none" stroke={platformColor(s.platform)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={x(last.t)} cy={y(last.r)} r={4} fill={platformColor(s.platform)} stroke="var(--surface)" strokeWidth={2} />
              </g>
            );
          })}
          {directLabels &&
            ends.map((e) => (
              <text key={e.platform} x={width - PAD.right + 10} y={e.y + 4} fontSize={11} fill="var(--text)">
                <tspan fontWeight={600} className="tabular">{e.r}</tspan>
                <tspan fill="var(--text-2)"> {PLATFORM_BY_ID[e.platform].name}</tspan>
              </text>
            ))}
          {hoverX !== null && <line x1={x(hoverX)} x2={x(hoverX)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--axis)" />}
          {hoverX !== null &&
            series.map((s) => {
              const p = at(s.points, hoverX);
              return p ? <circle key={s.platform} cx={x(hoverX)} cy={y(p.r)} r={4} fill={platformColor(s.platform)} stroke="var(--surface)" strokeWidth={2} /> : null;
            })}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={innerW}
            height={innerH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => {
              setHoverX(null);
              hide();
            }}
          />
        </svg>
      )}
      {node}
    </div>
  );
}
