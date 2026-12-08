"use client";

import { useEffect, useState } from "react";

export interface ClientSessionUser {
  uid: string;
  name: string;
  picture: string | null;
}

export interface ClientSession {
  status: "loading" | "authenticated" | "unauthenticated";
  user: ClientSessionUser | null;
  authRequired: boolean;
}

let cached: Promise<ClientSession> | null = null;
const listeners = new Set<(s: ClientSession) => void>();

function load(): Promise<ClientSession> {
  if (!cached) {
    cached = fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ user: ClientSessionUser | null; authRequired: boolean }>)
      .then((d): ClientSession => ({ status: d.user ? "authenticated" : "unauthenticated", user: d.user, authRequired: d.authRequired }))
      .catch((): ClientSession => {
        cached = null;
        return { status: "unauthenticated", user: null, authRequired: false };
      });
  }
  return cached;
}

/** The signed-in Google user, fetched once per page load and shared by every caller. */
export function useSession(): ClientSession {
  const [s, setS] = useState<ClientSession>({ status: "loading", user: null, authRequired: false });
  useEffect(() => {
    let alive = true;
    void load().then((v) => alive && setS(v));
    listeners.add(setS);
    return () => {
      alive = false;
      listeners.delete(setS);
    };
  }, []);
  return s;
}

export function getSession(): Promise<ClientSession> {
  return load();
}

/** Called after sign-out so every mounted component sees the change. */
export function resetSession(next: ClientSession) {
  cached = Promise.resolve(next);
  listeners.forEach((l) => l(next));
}
