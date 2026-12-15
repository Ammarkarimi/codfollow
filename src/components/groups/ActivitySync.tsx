"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { STORAGE } from "@/hooks/useLocalStorage";
import { onActivity, readActivity, type ActivityEvent } from "@/lib/activity";
import { onIdentityChange, readIdentity, readProfile, writeIdentity } from "@/lib/groups/client";
import { isSyncKind, LIMITS } from "@/lib/groups/validate";

/**
 * Mounted once in AppShell. When a group identity exists on this device it mirrors local activity
 * to the server (queued in localStorage, batched, retried with backoff), backfills recent history
 * once per identity, and keeps the identity's public handles in step with Connect profiles.
 * Without an identity it does nothing and nothing leaves the browser.
 */

const QUEUE_KEY = "cf:activity-queue";
const SYNC_KEY = "cf:activity-sync";
const BACKFILL = 500;
const MAX_QUEUE = 2000;

interface SyncState {
  userId?: string;
  backfilled?: boolean;
  profileSig?: string;
  profileName?: string;
}

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full: the queue is best effort, local activity is untouched */
  }
};

function enqueue(events: ActivityEvent[]) {
  const queue = readJson<ActivityEvent[]>(QUEUE_KEY, []);
  const ids = new Set(queue.map((e) => e.id));
  for (const e of events)
    if (isSyncKind(e.kind) && !ids.has(e.id)) {
      ids.add(e.id);
      queue.push(e);
    }
  writeJson(QUEUE_KEY, queue.slice(-MAX_QUEUE));
}

function createEngine() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let backoff = 0;
  let flushing = false;
  let blockedToken: string | null = null; // a token the server rejected: wait for a new identity
  let stopped = false;

  const schedule = (ms: number) => {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(flush, ms);
  };

  async function flush(keepalive = false) {
    const id = readIdentity();
    if (flushing || !id || id.token === blockedToken) return;
    const queue = readJson<ActivityEvent[]>(QUEUE_KEY, []);
    if (!queue.length) {
      backoff = 0;
      return;
    }
    flushing = true;
    const batch = queue.slice(0, LIMITS.batch);
    try {
      const body = JSON.stringify({ events: batch });
      const res = await fetch("/api/activity", {
        method: "POST",
        headers: { Authorization: `Bearer ${id.token}`, "Content-Type": "application/json" },
        body,
        keepalive: keepalive && body.length < 60_000,
      });
      if (res.status === 401) {
        blockedToken = id.token;
        return;
      }
      // 400/413 means the batch itself is unusable: drop it rather than retry forever.
      if (!res.ok && res.status !== 400 && res.status !== 413) throw new Error(String(res.status));
      const sent = new Set(batch.map((e) => e.id));
      const rest = readJson<ActivityEvent[]>(QUEUE_KEY, []).filter((e) => !sent.has(e.id));
      writeJson(QUEUE_KEY, rest);
      backoff = 0;
      if (rest.length) schedule(400); // more than one batch, or events that arrived mid-flight
    } catch {
      backoff = Math.min(backoff ? backoff * 2 : 2000, 5 * 60_000);
      schedule(backoff + Math.random() * 1000);
    } finally {
      flushing = false;
    }
  }

  /** First run for an identity on this device: send recent local history (idempotent server-side). */
  function backfill() {
    const id = readIdentity();
    if (!id) return;
    const state = readJson<SyncState>(SYNC_KEY, {});
    if (state.userId === id.userId && state.backfilled) return;
    enqueue(readActivity().filter((e) => isSyncKind(e.kind)).slice(-BACKFILL));
    writeJson(SYNC_KEY, { userId: id.userId, backfilled: true } satisfies SyncState);
    schedule(500);
  }

  /** Push Connect-profile handles (and a changed profile name) to the identity. */
  async function syncProfile() {
    const id = readIdentity();
    if (!id || id.token === blockedToken) return;
    const profile = readProfile();
    const handles = Object.fromEntries(Object.entries(profile.handles ?? {}).filter(([, v]) => v).sort(([a], [b]) => a.localeCompare(b)));
    const sig = JSON.stringify({ name: profile.name ?? "", handles });
    const state = readJson<SyncState>(SYNC_KEY, {});
    if (state.userId === id.userId && state.profileSig === sig) return;
    const name = profile.name?.trim();
    const nameChanged = state.userId === id.userId && state.profileName !== undefined && state.profileName !== (profile.name ?? "") && !!name;
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${id.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ handles, ...(nameChanged ? { name: name!.slice(0, LIMITS.displayName) } : {}) }),
      });
      if (!res.ok) return;
      const { user } = (await res.json()) as { user: { name: string } };
      writeJson(SYNC_KEY, { ...readJson<SyncState>(SYNC_KEY, {}), userId: id.userId, profileSig: sig, profileName: profile.name ?? "" } satisfies SyncState);
      if (user.name !== id.name) writeIdentity({ ...id, name: user.name });
    } catch {
      /* retried on the next check */
    }
  }

  const onIdentity = () => {
    blockedToken = null;
    backoff = 0;
    backfill();
    void syncProfile();
    schedule(300);
  };

  const offActivity = onActivity((e) => {
    if (!readIdentity() || !isSyncKind(e.kind)) return;
    enqueue([e]);
    schedule(1500); // ticks often come in bursts: batch them
  });
  const offIdentity = onIdentityChange(onIdentity);
  const onOnline = () => schedule(200);
  const onVisibility = () => {
    if (document.visibilityState === "hidden") void flush(true);
    else void syncProfile();
  };
  const onStorage = (e: StorageEvent) => e.key === STORAGE.profile && void syncProfile();
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("storage", onStorage);
  const interval = setInterval(() => void syncProfile(), 30_000);

  if (readIdentity()) onIdentity();

  return {
    syncProfile,
    stop() {
      stopped = true;
      clearTimeout(timer);
      clearInterval(interval);
      offActivity();
      offIdentity();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("storage", onStorage);
    },
  };
}

let engine: ReturnType<typeof createEngine> | null = null;

export function ActivitySync() {
  const path = usePathname();

  useEffect(() => {
    engine = createEngine();
    return () => {
      engine?.stop();
      engine = null;
    };
  }, []);

  // Profile edits on /connect land in localStorage from another hook instance: re-check on navigation.
  useEffect(() => {
    void engine?.syncProfile();
  }, [path]);

  return null;
}
