"use client";

import { Coffee } from "lucide-react";
import { useTooltip } from "@/components/charts/Tooltip";
import { addDays } from "@/lib/dates";
import type { Engagement } from "@/lib/gamification";

/** Single-hue intensity from the heatmap ramp; thresholds are fixed so a day always looks the same. */
const level = (n: number) => (n <= 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : n <= 10 ? 4 : 5);

const label = (key: string, opts: Intl.DateTimeFormatOptions) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

/** The last seven local days: practice actions per day, rest days marked with an icon and a word. */
export function ActivityStrip({ engagement }: { engagement: Engagement }) {
  const { today, days, streak } = engagement;
  const rest = new Set(streak.allRestDays);
  const cells = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const { show, hide, node } = useTooltip();

  return (
    <div>
      <ol className="grid grid-cols-7 gap-1.5" onPointerLeave={hide} aria-label="Practice in the last 7 days">
        {cells.map((d) => {
          const s = days[d] ?? { practice: 0, solves: 0, xp: 0 };
          const isRest = rest.has(d);
          const isToday = d === today;
          const text = `${label(d, { weekday: "long", month: "short", day: "numeric" })}: ${
            isRest ? "rest day" : `${s.practice} practice action${s.practice === 1 ? "" : "s"}, ${s.solves} solved, ${s.xp} XP`
          }${isToday ? " (today)" : ""}`;
          const tip = (
            <span>
              {isRest ? (
                <span className="text-ink-2">Rest day · streak kept</span>
              ) : (
                <>
                  <strong className="tabular">{s.practice}</strong> <span className="text-ink-2">actions · </span>
                  <strong className="tabular">{s.solves}</strong> <span className="text-ink-2">solved · </span>
                  <strong className="tabular">{s.xp}</strong> <span className="text-ink-2">XP</span>
                </>
              )}
              <span className="text-ink-2"> · {label(d, { weekday: "short", month: "short", day: "numeric" })}</span>
            </span>
          );
          return (
            <li key={d} className="flex flex-col items-center gap-1" aria-label={text}>
              <div
                tabIndex={0}
                className="grid h-9 w-full max-w-[44px] place-items-center rounded-md outline-offset-2"
                style={{
                  background: `var(--seq-${isRest ? 0 : level(s.practice)})`,
                  outline: isToday ? "2px solid var(--accent)" : undefined,
                }}
                onPointerMove={(e) => show(e.clientX, e.clientY, tip)}
                onFocus={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  show(r.left, r.bottom, tip);
                }}
                onBlur={hide}
              >
                {isRest && <Coffee size={14} className="text-ink-2" aria-hidden />}
              </div>
              <span className={`text-[11px] ${isToday ? "font-semibold text-ink" : "text-ink-2"}`}>{isToday ? "Today" : label(d, { weekday: "short" })}</span>
              <span className="text-[11px] text-ink-3 tabular">{isRest ? "rest" : s.practice}</span>
            </li>
          );
        })}
      </ol>
      {node}
    </div>
  );
}
