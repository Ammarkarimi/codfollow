"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Local-first persistence. Returns [value, setValue, hydrated].
 * `hydrated` is false during SSR and the first client render, so pages can avoid
 * flashing an empty state before localStorage is read.
 */
export function useLocalStorage<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch {
      /* corrupted entry: keep the initial value */
    }
    setHydrated(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key && e.newValue !== null) {
        try {
          setValue(JSON.parse(e.newValue) as T);
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(valueRef.current) : v;
      valueRef.current = next;
      setValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* storage full or disabled */
      }
    },
    [key],
  );

  return [value, set, hydrated];
}

export const STORAGE = {
  profile: "cf:profile",
  tracker: "cf:tracker",
  sheets: "cf:sheets",
  sheetProgress: "cf:sheet-progress",
  friends: "cf:friends",
  reminders: "cf:reminders",
} as const;
