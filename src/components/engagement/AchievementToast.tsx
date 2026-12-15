"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ACHIEVEMENTS_SEEN_KEY, type Achievement } from "@/lib/gamification";
import { AchievementIcon } from "./AchievementIcon";
import { useEngagement } from "./useEngagement";

/*
 * Only one mounted instance announces (the earliest still mounted), so the toast can be mounted
 * globally in AppShell and on /today at the same time without double toasts.
 */
let seq = 0;
const order: number[] = [];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function usePrimaryInstance() {
  const [id] = useState(() => ++seq);
  const [primary, setPrimary] = useState(false);
  useEffect(() => {
    order.push(id);
    const update = () => setPrimary(order[0] === id);
    listeners.add(update);
    notify();
    return () => {
      order.splice(order.indexOf(id), 1);
      listeners.delete(update);
      notify();
    };
  }, [id]);
  return primary;
}

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_SEEN_KEY);
    return raw === null ? null : new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function writeSeen(ids: Iterable<string>) {
  try {
    localStorage.setItem(ACHIEVEMENTS_SEEN_KEY, JSON.stringify([...ids]));
  } catch {
    /* storage disabled: we'll just announce again next time */
  }
}

interface Toast {
  key: number;
  achievement?: Achievement;
  /** A catch-up notice instead of a single achievement. */
  count?: number;
  text?: string;
}

export function AchievementToast() {
  return usePrimaryInstance() ? <ToastHost /> : null;
}

function ToastHost() {
  const { engagement, sectionsReady } = useEngagement();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);

  useEffect(() => {
    if (!engagement || !sectionsReady) return;
    const unlocked = engagement.achievements.filter((a) => a.unlockedAt);
    const seen = readSeen();
    if (seen === null) {
      // First visit with this feature: don't replay history as a burst of toasts.
      writeSeen(unlocked.map((a) => a.id));
      if (unlocked.length)
        setToasts((t) => [...t, { key: ++next.current, count: unlocked.length, text: `You've already earned ${unlocked.length} achievement${unlocked.length === 1 ? "" : "s"} from your past practice.` }]);
      return;
    }
    const fresh = unlocked.filter((a) => !seen.has(a.id));
    if (!fresh.length) return;
    writeSeen([...seen, ...fresh.map((a) => a.id)]);
    const shown = fresh.length > 3 ? fresh.slice(0, 2) : fresh;
    const extra = fresh.length - shown.length;
    setToasts((t) => [
      ...t,
      ...shown.map((a) => ({ key: ++next.current, achievement: a })),
      ...(extra ? [{ key: ++next.current, count: extra, text: `…and ${extra} more achievement${extra === 1 ? "" : "s"}.` }] : []),
    ]);
  }, [engagement, sectionsReady]);

  const dismiss = useCallback((key: number) => setToasts((t) => t.filter((x) => x.key !== key)), []);

  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed bottom-4 right-4 z-40 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.slice(-4).map((t) => (
        <ToastCard key={t.key} toast={t} onDismiss={dismiss} />
      ))}
    </div>
  );
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: (key: number) => void }) {
  const [paused, setPaused] = useState(false);
  const close = () => onDismiss(toast.key);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => onDismiss(toast.key), 9000);
    return () => clearTimeout(t);
  }, [paused, onDismiss, toast.key]);
  const a = toast.achievement;
  return (
    <div
      className="card pointer-events-auto flex items-start gap-3 p-3 shadow-lg"
      style={{ boxShadow: "0 8px 28px rgba(0,0,0,0.14)" }}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <AchievementIcon group={a?.group ?? "solve"} unlocked size={34} />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium uppercase tracking-wider text-ink-3">{a ? "Achievement unlocked" : "Achievements"}</div>
        {a ? (
          <>
            <div className="text-sm font-semibold">{a.name}</div>
            <div className="text-xs text-ink-2">
              {a.description}
              {a.detail ? ` (${a.detail})` : ""}
            </div>
          </>
        ) : (
          <div className="text-sm">{toast.text}</div>
        )}
        <Link href="/today#achievements" className="mt-1 inline-block text-xs text-accent underline underline-offset-2" onClick={close}>
          See all achievements
        </Link>
      </div>
      <button className="text-ink-3 hover:text-ink" aria-label="Dismiss" onClick={close}>
        <X size={14} />
      </button>
    </div>
  );
}
