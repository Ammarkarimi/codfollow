"use client";

import { useCallback, useMemo } from "react";
import { recordActivity } from "@/lib/activity";
import { newQuestion, type TrackedQuestion } from "@/lib/tracker";
import { initialSrs } from "@/lib/srs";
import { STORAGE, useLocalStorage } from "./useLocalStorage";

/** Sheet ticks double as tracker entries, so everything you solve lands in the review queue. */
export function useSheetProgress(sheetId: string) {
  const [progress, setProgress, hydrated] = useLocalStorage<Record<string, Record<string, boolean>>>(STORAGE.sheetProgress, {});
  const [, setTracker] = useLocalStorage<TrackedQuestion[]>(STORAGE.tracker, []);
  const done = useMemo(() => progress[sheetId] ?? {}, [progress, sheetId]);

  const toggle = useCallback(
    (p: { url: string; title: string; difficulty?: string; tags?: string[] }, syncToTracker: boolean) => {
      const next = !done[p.url];
      setProgress((all) => ({ ...all, [sheetId]: { ...(all[sheetId] ?? {}), [p.url]: next } }));
      recordActivity({ kind: next ? "sheet_tick" : "sheet_untick", ref: p.url, title: p.title, meta: { sheetId, ...(p.difficulty ? { difficulty: p.difficulty } : {}) } });
      if (!next || !syncToTracker) return;
      const q = newQuestion(p.url, { title: p.title, difficulty: p.difficulty, tags: p.tags }, "solved");
      if (!q) return;
      setTracker((list) =>
        list.some((x) => x.id === q.id)
          ? list.map((x) => (x.id === q.id && x.status !== "solved" ? { ...x, status: "solved", solvedAt: new Date().toISOString(), srs: x.srs ?? initialSrs() } : x))
          : [q, ...list],
      );
    },
    [done, sheetId, setProgress, setTracker],
  );

  return { done, toggle, hydrated };
}
