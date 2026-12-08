"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, LogOut, Pencil, Trash2, UserRound } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { api, createIdentity, readProfile, signInWithKey, writeIdentity } from "@/lib/groups/client";
import type { Identity, PublicUser } from "@/lib/groups/types";
import { LIMITS } from "@/lib/groups/validate";

export const PRIVACY_NOTE =
  "No email or password. Groups see your display name, the public handles from Connect profiles and what you practise here (sheet ticks, arena solves, daily challenges).";

/** First run: pick a display name, or paste a device key from another device. */
export function IdentitySetup({ onDone, cta = "Continue", compact = false }: { onDone?: (id: Identity) => void; cta?: string; compact?: boolean }) {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<"name" | "key" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  useEffect(() => setName((n) => n || readProfile().name || ""), []);

  const run = async (kind: "name" | "key", fn: () => Promise<Identity>) => {
    setBusy(kind);
    setError(null);
    try {
      // Not `onDone?.(await fn())`: optional call skips evaluating its argument when onDone is absent.
      const id = await fn();
      onDone?.(id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void run("name", () => createIdentity(name.trim()));
        }}
      >
        <label className="text-xs font-medium text-ink-2" htmlFor="identity-name">
          Display name
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="identity-name"
            className="input"
            placeholder="e.g. Ayesha"
            maxLength={LIMITS.displayName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="nickname"
          />
          <button className="btn btn-primary shrink-0" disabled={!name.trim() || busy !== null}>
            {busy === "name" ? "Creating…" : cta}
          </button>
        </div>
      </form>
      {!compact && <p className="mt-2 text-xs text-ink-3">{PRIVACY_NOTE}</p>}
      <div className="mt-3 text-xs">
        {!showKey ? (
          <button className="inline-flex items-center gap-1 text-ink-2 hover:text-ink" onClick={() => setShowKey(true)}>
            <KeyRound size={12} aria-hidden /> Already joined on another device? Use your device key
          </button>
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (key.trim()) void run("key", () => signInWithKey(key));
            }}
          >
            <input className="input font-mono !text-xs" placeholder="Paste device key" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Device key" autoComplete="off" />
            <button className="btn shrink-0" disabled={!key.trim() || busy !== null}>
              {busy === "key" ? "Checking…" : "Sign in"}
            </button>
          </form>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-ink-2">
          {error}
        </p>
      )}
    </div>
  );
}

/** Signed in: rename, copy the device key, sign out, delete. */
export function IdentityCard({ identity }: { identity: Identity }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(identity.name);
  const [reveal, setReveal] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(identity.name), [identity.name]);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const { user } = await api<{ user: PublicUser }>("/api/me", { method: "PATCH", body: { name } });
      writeIdentity({ ...identity, name: user.name });
      setEditing(false);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm("Delete your group identity? You'll leave every group and your synced activity is removed from the server. Local progress in this browser stays.")) return;
    setBusy(true);
    try {
      await api("/api/me", { method: "DELETE" });
      writeIdentity(null);
      localStorage.removeItem("cf:activity-sync");
      localStorage.removeItem("cf:activity-queue");
    } catch (e) {
      setMsg((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <section className="card p-5" aria-labelledby="identity-title">
      <h2 id="identity-title" className="flex items-center gap-2 text-sm font-semibold">
        <UserRound size={15} aria-hidden /> Your group identity
      </h2>
      {editing ? (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input className="input" value={name} maxLength={LIMITS.displayName} onChange={(e) => setName(e.target.value)} aria-label="Display name" autoFocus />
          <button className="btn btn-primary shrink-0" disabled={busy || !name.trim()}>
            Save
          </button>
          <button type="button" className="btn shrink-0" onClick={() => (setEditing(false), setName(identity.name))}>
            Cancel
          </button>
        </form>
      ) : (
        <div className="mt-3 flex items-center gap-2 text-sm">
          <span className="font-medium">{identity.name}</span>
          <button className="text-ink-3 hover:text-ink" aria-label="Change display name" onClick={() => setEditing(true)}>
            <Pencil size={13} />
          </button>
        </div>
      )}

      <div className="mt-4 text-xs font-medium text-ink-2">Device key</div>
      <p className="mt-0.5 text-xs text-ink-3">Your only way in from another browser or phone. Keep it private, like a password.</p>
      <div className="mt-2 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-surface-2 px-2.5 py-1.5 font-mono text-xs">{reveal ? identity.token : "•".repeat(24)}</code>
        <button className="btn !px-2" onClick={() => setReveal((r) => !r)} aria-label={reveal ? "Hide device key" : "Show device key"}>
          {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
        <CopyButton text={identity.token} label="Copy" />
      </div>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
        <button
          className="btn"
          onClick={() => confirm("Sign out on this device? Copy your device key first if you want to come back.") && writeIdentity(null)}
          disabled={busy}
        >
          <LogOut size={14} aria-hidden /> Sign out here
        </button>
        <button className="btn" onClick={remove} disabled={busy}>
          <Trash2 size={14} aria-hidden /> Delete my group data
        </button>
      </div>
      {msg && (
        <p role="alert" className="mt-2 text-xs text-ink-2">
          {msg}
        </p>
      )}
    </section>
  );
}
