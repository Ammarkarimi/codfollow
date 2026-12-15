"use client";

import { useEffect } from "react";
import { notifyLocalStorage } from "@/hooks/useLocalStorage";
import { getSession } from "@/hooks/useSession";
import { readIdentity, writeIdentity } from "@/lib/groups/client";
import { hashString, isSyncedKey, mergeRaw } from "@/lib/sync/keys";

/**
 * Mounted once in AppShell. For a signed-in Google user it:
 * 1. points the groups identity at the account (the server reads the session cookie),
 * 2. keeps this browser's progress (sheets, arena, tracker, activity, goals…) in step with the
 *    account's copy on the server, so it follows the user to any device.
 * Progress still lives in localStorage first: the app stays fast and works offline.
 */

const META_KEY = "cf:sync-meta";
const OWNER_KEY = "cf:owner";
const RELOADED_KEY = "cf:sync-reloaded";
const PUSH_EVERY = 4000;
const PULL_EVERY = 60_000;
const BATCH_BYTES = 3_000_000;

interface KeyMeta {
  /** Hash of the value last agreed with the server. */
  h: string;
  /** Server's updatedAt for that value. */
  s: number;
}
interface Meta {
  uid: string;
  lastPull: number;
  keys: Record<string, KeyMeta>;
}

const readMeta = (uid: string): Meta => {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? "null") as Meta | null;
    if (m && m.uid === uid && m.keys) return m;
  } catch {
    /* fall through */
  }
  return { uid, lastPull: 0, keys: {} };
};
const writeMeta = (m: Meta) => {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {
    /* storage full: sync retries later */
  }
};

function syncedKeys(): string[] {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && isSyncedKey(k)) out.push(k);
  }
  return out;
}

/** Remove another account's progress from this browser (it is safe on the server). */
export function clearLocalAccountData() {
  for (const k of syncedKeys()) localStorage.removeItem(k);
  for (const k of [META_KEY, OWNER_KEY, "cf:activity-queue", "cf:activity-sync"]) localStorage.removeItem(k);
  writeIdentity(null);
  notifyLocalStorage();
}

function setLocal(key: string, value: string) {
  const old = localStorage.getItem(key);
  localStorage.setItem(key, value);
  // Let mounted useLocalStorage hooks pick the new value up.
  window.dispatchEvent(new StorageEvent("storage", { key, oldValue: old, newValue: value, storageArea: localStorage }));
}

function createEngine(uid: string) {
  let busy = false;
  let stopped = false;
  let lastPullAt = 0;

  async function pull(full = false): Promise<boolean> {
    const meta = readMeta(uid);
    const since = full ? 0 : meta.lastPull;
    const res = await fetch(`/api/state?since=${since}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`pull ${res.status}`);
    const { state, now } = (await res.json()) as { state: Record<string, { value: string; updatedAt: number }>; now: number };
    let changed = false;
    for (const [key, remote] of Object.entries(state)) {
      if (!isSyncedKey(key)) continue;
      const local = localStorage.getItem(key);
      const m = meta.keys[key];
      if (local === null) {
        setLocal(key, remote.value);
        meta.keys[key] = { h: hashString(remote.value), s: remote.updatedAt };
        changed = true;
        continue;
      }
      const localHash = hashString(local);
      if (localHash === hashString(remote.value)) {
        meta.keys[key] = { h: localHash, s: remote.updatedAt };
        continue;
      }
      if (m && localHash === m.h) {
        // Unchanged here since the last sync: the server copy is newer.
        if (remote.updatedAt > m.s) {
          setLocal(key, remote.value);
          meta.keys[key] = { h: hashString(remote.value), s: remote.updatedAt };
          changed = true;
        }
        continue;
      }
      // Both sides changed: merge, keep the result locally, and let the next push upload it.
      const merged = mergeRaw(key, local, remote.value, true);
      if (merged !== local) {
        setLocal(key, merged);
        changed = true;
      }
      meta.keys[key] = { h: hashString(remote.value), s: remote.updatedAt };
    }
    meta.lastPull = Math.max(meta.lastPull, now - 5000);
    writeMeta(meta);
    lastPullAt = Date.now();
    return changed;
  }

  async function push(keepalive = false) {
    const meta = readMeta(uid);
    const items: { key: string; value: string; updatedAt: number }[] = [];
    let bytes = 0;
    for (const key of syncedKeys()) {
      const value = localStorage.getItem(key);
      if (value === null) continue;
      const h = hashString(value);
      if (meta.keys[key]?.h === h) continue;
      if (value.length > 1_500_000) continue;
      if (bytes + value.length > BATCH_BYTES && items.length) break;
      items.push({ key, value, updatedAt: Date.now() });
      bytes += value.length;
    }
    if (!items.length) return;
    const body = JSON.stringify({ items });
    const res = await fetch("/api/state", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body,
      keepalive: keepalive && body.length < 60_000,
    });
    if (!res.ok) throw new Error(`push ${res.status}`);
    const fresh = readMeta(uid);
    for (const it of items) fresh.keys[it.key] = { h: hashString(it.value), s: it.updatedAt };
    writeMeta(fresh);
  }

  async function tick(opts: { pull?: boolean; keepalive?: boolean } = {}) {
    if (busy || stopped) return;
    busy = true;
    try {
      if (opts.pull || Date.now() - lastPullAt > PULL_EVERY) await pull();
      await push(opts.keepalive);
    } catch {
      /* offline or server busy: retried on the next tick */
    } finally {
      busy = false;
    }
  }

  async function start() {
    busy = true;
    try {
      const changed = await pull(true);
      await push();
      // First sync on this device brought progress in: reload once so every page reads it.
      if (changed && sessionStorage.getItem(RELOADED_KEY) !== uid) {
        sessionStorage.setItem(RELOADED_KEY, uid);
        location.reload();
        return;
      }
      sessionStorage.setItem(RELOADED_KEY, uid);
    } catch {
      /* retried by the interval */
    } finally {
      busy = false;
    }
  }

  const interval = setInterval(() => void tick(), PUSH_EVERY);
  const onVisibility = () => void tick(document.visibilityState === "hidden" ? { keepalive: true } : { pull: true });
  document.addEventListener("visibilitychange", onVisibility);
  void start();

  return {
    flush: () => tick({ keepalive: true }),
    stop() {
      stopped = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}

let engine: ReturnType<typeof createEngine> | null = null;

/** Upload anything not yet synced (used before signing out). */
export async function flushAccountSync() {
  await engine?.flush();
}

export function AccountSync() {
  useEffect(() => {
    let cancelled = false;
    void getSession().then((s) => {
      if (cancelled || !s.user) return;
      const uid = s.user.uid;
      const owner = localStorage.getItem(OWNER_KEY);
      if (owner && owner !== uid) clearLocalAccountData();
      localStorage.setItem(OWNER_KEY, uid);
      const id = readIdentity();
      if (!id || id.userId !== uid || id.token !== "session") writeIdentity({ userId: uid, token: "session", name: s.user.name });
      engine = createEngine(uid);
    });
    return () => {
      cancelled = true;
      engine?.stop();
      engine = null;
    };
  }, []);
  return null;
}
