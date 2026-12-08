"use client";

import { useEffect, useMemo, useState } from "react";
import { STORAGE } from "@/hooks/useLocalStorage";
import { onActivity, readActivity, type ActivityEvent } from "@/lib/activity";
import { computeEngagement, type Engagement, type SectionMap } from "@/lib/gamification";
import type { Sheet } from "@/lib/tracker";

/** The local activity log, kept in sync with this tab (onActivity) and other tabs (storage events). */
export function useActivityLog() {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const reload = () => setEvents(readActivity());
    reload();
    setHydrated(true);
    const off = onActivity(reload);
    const onStorage = (e: StorageEvent) => e.key === "cf:activity" && reload();
    window.addEventListener("storage", onStorage);
    return () => {
      off();
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return { events, hydrated };
}

interface SheetInfo {
  title: string;
  sections: { name: string; refs: string[] }[];
}

// Built-in sheet sections are static: fetch each id at most once per page load.
const builtinCache = new Map<string, SheetInfo | null>();
const inflight = new Map<string, Promise<void>>();

async function loadBuiltin(ids: string[]): Promise<void> {
  const missing = ids.filter((id) => !builtinCache.has(id) && !inflight.has(id));
  if (missing.length) {
    const p = fetch(`/api/daily/sheets?ids=${encodeURIComponent(missing.join(","))}`)
      .then((r) => (r.ok ? r.json() : { sheets: {} }))
      .then((j: { sheets: Record<string, SheetInfo> }) => {
        for (const id of missing) builtinCache.set(id, j.sheets?.[id] ?? null);
      })
      .catch(() => {
        for (const id of missing) builtinCache.set(id, null);
      })
      .finally(() => missing.forEach((id) => inflight.delete(id)));
    missing.forEach((id) => inflight.set(id, p));
  }
  await Promise.all(ids.map((id) => inflight.get(id)).filter(Boolean));
}

function readCustomSheets(): Sheet[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE.sheets) ?? "[]") as Sheet[];
  } catch {
    return [];
  }
}

/** Sections and titles for every sheet the user has ticked in (custom sheets from localStorage, built-ins from the API). */
export function useSheetInfo(events: ActivityEvent[], hydrated: boolean) {
  const ids = useMemo(() => {
    const s = new Set<string>();
    for (const e of events) if ((e.kind === "sheet_tick" || e.kind === "sheet_untick") && typeof e.meta?.sheetId === "string" && e.meta.sheetId) s.add(e.meta.sheetId);
    return [...s].sort();
  }, [events]);
  const key = ids.join(",");
  const [info, setInfo] = useState<{ key: string; sheets: Record<string, SheetInfo> } | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const list = key ? key.split(",") : [];
    const custom = new Map(readCustomSheets().map((s) => [s.id, s]));
    const builtin = list.filter((id) => !custom.has(id));
    loadBuiltin(builtin).then(() => {
      if (cancelled) return;
      const sheets: Record<string, SheetInfo> = {};
      for (const id of list) {
        const c = custom.get(id);
        if (c) sheets[id] = { title: c.title, sections: c.sections.map((s) => ({ name: s.name, refs: s.problems.map((p) => p.url) })) };
        else if (builtinCache.get(id)) sheets[id] = builtinCache.get(id)!;
      }
      setInfo({ key, sheets });
    });
    return () => {
      cancelled = true;
    };
  }, [key, hydrated]);

  const sheets = useMemo(() => info?.sheets ?? {}, [info]);
  const sections: SectionMap = useMemo(() => Object.fromEntries(Object.entries(sheets).map(([id, s]) => [id, s.sections])), [sheets]);
  return { sheets, sections, ready: hydrated && info?.key === key };
}

/** Re-renders every `ms` so day boundaries and countdowns move on their own. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Everything engagement-related, computed in the user's own time zone. */
export function useEngagement() {
  const { events, hydrated } = useActivityLog();
  const { sheets, sections, ready } = useSheetInfo(events, hydrated);
  const now = useNow(60_000);
  // Recompute when the local minute changes (cheap: a few thousand events at most).
  const minute = now ? Math.floor(now.getTime() / 60_000) : 0;
  const engagement: Engagement | null = useMemo(
    () => (hydrated && now ? computeEngagement(events, { now: new Date(minute * 60_000), sections }) : null),
    [events, sections, hydrated, minute], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return { events, engagement, sheets, sectionsReady: ready, hydrated: hydrated && !!now, now };
}
