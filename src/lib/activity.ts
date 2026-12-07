"use client";

/**
 * Activity log: the single contract every feature uses to report what the user did.
 * - Stored locally (localStorage "cf:activity") so XP, streaks and goals work offline.
 * - Broadcast as a DOM event so <ActivitySync/> can mirror it to the server for groups.
 */
export type ActivityKind =
  | "sheet_tick" // ticked a problem in any sheet / company list (ref = problem URL)
  | "sheet_untick"
  | "arena_solve" // all tests passed in the built-in arena (ref = "arena:<slug>")
  | "arena_attempt" // a submission that failed
  | "review" // spaced-repetition review graded (meta.grade 0-3)
  | "tracker_add"
  | "daily_done" // daily challenge completed (ref = problem URL or arena ref)
  | "mock_done"; // mock interview finished (meta.solved, meta.total)

export interface ActivityEvent {
  id: string;
  kind: ActivityKind;
  at: string; // ISO
  ref: string; // canonical problem URL, or "arena:<slug>"
  title: string;
  meta?: Record<string, string | number | boolean>;
}

const KEY = "cf:activity";
const MAX = 5000;
export const ACTIVITY_EVENT = "cf:activity";

export function readActivity(): ActivityEvent[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as ActivityEvent[];
  } catch {
    return [];
  }
}

export function recordActivity(e: Omit<ActivityEvent, "id" | "at">): ActivityEvent | null {
  if (typeof window === "undefined") return null;
  const event: ActivityEvent = {
    ...e,
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
  };
  const list = readActivity();
  list.push(event);
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    /* storage full */
  }
  window.dispatchEvent(new CustomEvent<ActivityEvent>(ACTIVITY_EVENT, { detail: event }));
  return event;
}

export function onActivity(cb: (e: ActivityEvent) => void): () => void {
  const handler = (ev: Event) => cb((ev as CustomEvent<ActivityEvent>).detail);
  window.addEventListener(ACTIVITY_EVENT, handler);
  return () => window.removeEventListener(ACTIVITY_EVENT, handler);
}
