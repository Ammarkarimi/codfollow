"use client";

import { useCallback, useState, type ReactNode } from "react";

/** One floating tooltip per chart. Content is React nodes, so labels are always text, never HTML. */
export function useTooltip() {
  const [tip, setTip] = useState<{ x: number; y: number; content: ReactNode } | null>(null);
  const show = useCallback((x: number, y: number, content: ReactNode) => setTip({ x, y, content }), []);
  const hide = useCallback(() => setTip(null), []);
  const node = tip ? (
    <div
      className="tooltip"
      role="status"
      style={{
        left: Math.min(tip.x + 14, (typeof window !== "undefined" ? window.innerWidth : 9999) - 220),
        top: tip.y + 14,
      }}
    >
      {tip.content}
    </div>
  ) : null;
  return { show, hide, node };
}

export function TipRow({ color, value, label, line = true }: { color?: string; value: ReactNode; label: ReactNode; line?: boolean }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      {color && (
        <span
          aria-hidden
          style={{ background: color, width: line ? 12 : 8, height: line ? 2 : 8, borderRadius: line ? 1 : 2 }}
        />
      )}
      <span className="font-semibold text-ink tabular">{value}</span>
      <span className="text-ink-2">{label}</span>
    </div>
  );
}
