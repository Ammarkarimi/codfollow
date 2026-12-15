"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LogIn, LogOut } from "lucide-react";
import { resetSession, useSession } from "@/hooks/useSession";
import { clearLocalAccountData, flushAccountSync } from "./AccountSync";

/** Header avatar with sign-out, or a sign-in button. */
export function UserMenu({ compact = false }: { compact?: boolean }) {
  const { status, user } = useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (status === "loading") return <span className="h-8 w-8" aria-hidden />;
  if (!user)
    return (
      <Link href="/signin" className={compact ? "btn" : "btn btn-primary"}>
        <LogIn size={15} aria-hidden /> Sign in
      </Link>
    );

  async function signOut() {
    setBusy(true);
    try {
      await flushAccountSync();
    } catch {
      /* best effort: the server copy is at most a few seconds old */
    }
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
    clearLocalAccountData();
    resetSession({ status: "unauthenticated", user: null, authRequired: true });
    // A full page load on purpose: it drops every in-memory copy of the signed-out account.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.href = "/";
  }

  const initial = user.name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="relative" ref={ref}>
      <button className="flex items-center gap-2 rounded-full p-0.5 hover:bg-surface-2" aria-label={`Account: ${user.name}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {user.picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.picture} alt="" width={30} height={30} referrerPolicy="no-referrer" className="h-[30px] w-[30px] rounded-full" />
        ) : (
          <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-accent text-sm font-semibold text-accent-ink">{initial}</span>
        )}
      </button>
      {open && (
        <div className="card absolute right-0 top-11 z-40 w-60 p-2 shadow-lg">
          <div className="px-2 py-1.5">
            <div className="truncate text-sm font-medium">{user.name}</div>
            <div className="text-xs text-ink-3">Signed in with Google. Progress syncs to your account.</div>
          </div>
          <button className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-2 disabled:opacity-60" onClick={signOut} disabled={busy}>
            <LogOut size={15} aria-hidden /> {busy ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}
