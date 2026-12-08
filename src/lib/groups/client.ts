"use client";

import { useEffect, useState } from "react";
import { STORAGE } from "@/hooks/useLocalStorage";
import type { ProfileConfig } from "@/lib/share";
import type { Identity, PublicUser } from "./types";

/** Browser side of groups: the anonymous identity ("device key") and an authenticated fetch helper. */

export const IDENTITY_KEY = "cf:identity";
export const IDENTITY_EVENT = "cf:identity-change";

export function readIdentity(): Identity | null {
  if (typeof window === "undefined") return null;
  try {
    const v = JSON.parse(localStorage.getItem(IDENTITY_KEY) ?? "null") as Identity | null;
    return v && typeof v.token === "string" && typeof v.userId === "string" ? v : null;
  } catch {
    return null;
  }
}

export function writeIdentity(id: Identity | null): void {
  try {
    if (id) localStorage.setItem(IDENTITY_KEY, JSON.stringify(id));
    else localStorage.removeItem(IDENTITY_KEY);
  } catch {
    /* storage disabled */
  }
  window.dispatchEvent(new CustomEvent(IDENTITY_EVENT));
}

export function onIdentityChange(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => e.key === IDENTITY_KEY && cb();
  window.addEventListener(IDENTITY_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(IDENTITY_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useIdentity(): { identity: Identity | null; hydrated: boolean } {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const read = () => setIdentity(readIdentity());
    read();
    setHydrated(true);
    return onIdentityChange(read);
  }, []);
  return { identity, hydrated };
}

export function readProfile(): ProfileConfig {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE.profile) ?? "null") as ProfileConfig | null;
    return p && typeof p === "object" ? { name: p.name, handles: p.handles ?? {} } : { handles: {} };
  } catch {
    return { handles: {} };
  }
}

export class ClientApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  const token = opts.token === undefined ? readIdentity()?.token : opts.token;
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? "GET",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ClientApiError(0, "You seem to be offline. Try again when you're connected.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ClientApiError(res.status, data.error ?? `Request failed (${res.status})`);
  return data;
}

/** Creates the identity on the server, seeded with public handles from Connect profiles. */
export async function createIdentity(name: string): Promise<Identity> {
  const { handles } = readProfile();
  const res = await api<{ userId: string; token: string; user: PublicUser }>("/api/me", { method: "POST", body: { name, handles }, token: null });
  const id: Identity = { userId: res.userId, token: res.token, name: res.user.name };
  writeIdentity(id);
  return id;
}

/** "Sign in" on another device by pasting the device key. */
export async function signInWithKey(key: string): Promise<Identity> {
  const token = key.trim();
  const { user } = await api<{ user: PublicUser }>("/api/me", { token });
  const id: Identity = { userId: user.id, token, name: user.name };
  writeIdentity(id);
  return id;
}

export function timeAgo(iso: string, now: number = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: d > 300 ? "numeric" : undefined });
}

export const inviteLink = (code: string) => `${window.location.origin}/groups/join/${code}`;
