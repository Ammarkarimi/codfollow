"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

/**
 * Local-first persistence backed by one shared store: localStorage itself.
 *
 * Every hook instance reads the same key from the same place, so two components using
 * `cf:tracker` on one page always agree, and a write from any of them (or from account
 * sync pulling another device's progress) reaches all of them at once. Writes made with
 * an updater function always start from the latest stored value, never a stale copy.
 *
 * Returns [value, setValue, hydrated]. `hydrated` is false during SSR and the hydration
 * render, so pages can avoid flashing an empty state before localStorage is read.
 */
export function useLocalStorage<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void, boolean] {
  // Pin the first `initial` so a fresh `[]` literal on each render can't change the snapshot.
  const [fallback] = useState(initial);
  const getSnapshot = useCallback(() => readStored(key, fallback), [key, fallback]);
  const getServerSnapshot = useCallback(() => fallback, [fallback]);
  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = useHydrated();

  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(readStored(key, fallback)) : v;
      writeStored(key, next);
    },
    [key, fallback],
  );

  return [value, set, hydrated];
}

/** True once the component has hydrated on the client (false on the server and in the hydration render). */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, clientTrue, serverFalse);
}

const noopSubscribe = () => () => {};
const clientTrue = () => true;
const serverFalse = () => false;

const CHANGE_EVENT = "cf:local-storage";

/**
 * Tell mounted hooks that localStorage changed outside `useLocalStorage` (account sync,
 * sign-out, direct writes). Cheap: each hook re-reads its key and only re-renders if
 * the stored text actually changed.
 */
export function notifyLocalStorage(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange); // other tabs
  window.addEventListener(CHANGE_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** Parsed values cached by their raw text, so snapshots stay referentially stable between changes. */
const parsed = new Map<string, { raw: string; value: unknown }>();
/** Values that could not be persisted (storage full or disabled) still live for this page view. */
const memory = new Map<string, string>();

function readRaw(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readStored<T>(key: string, fallback: T): T {
  const raw = readRaw(key);
  if (raw === null) return fallback;
  const hit = parsed.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  try {
    const value = JSON.parse(raw) as T;
    parsed.set(key, { raw, value });
    return value;
  } catch {
    return fallback; // corrupted entry: keep the initial value
  }
}

function writeStored<T>(key: string, next: T): void {
  const raw = JSON.stringify(next);
  parsed.set(key, { raw, value: next });
  try {
    localStorage.setItem(key, raw);
    memory.delete(key);
  } catch {
    memory.set(key, raw);
  }
  notifyLocalStorage();
}

export const STORAGE = {
  profile: "cf:profile",
  tracker: "cf:tracker",
  sheets: "cf:sheets",
  sheetProgress: "cf:sheet-progress",
  friends: "cf:friends",
  reminders: "cf:reminders",
} as const;
