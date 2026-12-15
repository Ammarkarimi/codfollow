"use client";

import { useState } from "react";
import { useTooltip } from "./Tooltip";

/** Horizontal single-series bars: thin, rounded at the data end, value at the tip. */
export function BarList({
  items,
  color = "var(--series-1)",
  limit = 10,
  unit = "solved",
}: {
  items: { name: string; count: number }[];
  color?: string;
  limit?: number;
  unit?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const { show, hide, node } = useTooltip();
  const list = expanded ? items : items.slice(0, limit);
  const max = Math.max(1, ...items.map((i) => i.count));
  if (!items.length) return <p className="py-6 text-center text-sm text-ink-2">No topic data from connected platforms yet.</p>;
  return (
    <div>
      <ul className="space-y-1.5" onPointerLeave={hide}>
        {list.map((it) => (
          <li
            key={it.name}
            className="grid grid-cols-[minmax(100px,170px)_1fr] items-center gap-3 text-sm"
            onPointerMove={(e) => show(e.clientX, e.clientY, <span><strong className="tabular">{it.count.toLocaleString("en-US")}</strong> <span className="text-ink-2">{unit} · {it.name}</span></span>)}
          >
            <span className="truncate text-ink-2" title={it.name}>{it.name}</span>
            <span className="flex items-center gap-2">
              <span
                className="block h-3.5"
                style={{ width: `${Math.max(1.5, (it.count / max) * 82)}%`, background: color, borderRadius: "0 4px 4px 0" }}
              />
              <span className="text-xs font-medium tabular">{it.count.toLocaleString("en-US")}</span>
            </span>
          </li>
        ))}
      </ul>
      {items.length > limit && (
        <button className="mt-3 text-xs text-accent underline underline-offset-2" onClick={() => setExpanded((e) => !e)}>
          {expanded ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
      {node}
    </div>
  );
}

/** Tall segmented bar: one whole split into parts, share printed inside when it fits. */
export function SegmentedBar({
  parts,
  label,
}: {
  parts: { name: string; value: number; color: string; ink: string }[];
  label: string;
}) {
  const { show, hide, node } = useTooltip();
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) return null;
  const visible = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={`${label}: ${visible.map((p) => `${p.name} ${p.value}`).join(", ")}`} onPointerLeave={hide}>
        {visible.map((p) => {
          const pct = (p.value / total) * 100;
          return (
            <div
              key={p.name}
              className="flex h-full items-center overflow-hidden rounded px-2 text-xs font-medium tabular"
              style={{ width: `${pct}%`, background: p.color, color: p.ink }}
              onPointerMove={(e) => show(e.clientX, e.clientY, <span><strong className="tabular">{p.value.toLocaleString("en-US")}</strong> <span className="text-ink-2">{p.name} · {pct.toFixed(0)}%</span></span>)}
            >
              {pct >= 12 ? `${Math.round(pct)}%` : ""}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        {visible.map((p) => (
          <span key={p.name} className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
            {p.name} <strong className="text-ink tabular">{p.value.toLocaleString("en-US")}</strong>
          </span>
        ))}
      </div>
      {node}
    </div>
  );
}

export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label} className="h-2 w-full rounded-full bg-accent-soft">
      <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}
