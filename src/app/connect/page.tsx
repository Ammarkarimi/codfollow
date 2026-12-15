"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { PlatformDot } from "@/components/PlatformDot";
import { PageHeader } from "@/components/ui";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { DEMO_PROFILE } from "@/lib/demo";
import { PLATFORMS, sanitizeHandle } from "@/lib/platforms/meta";
import { profileQuery, hasAnyHandle, type ProfileConfig } from "@/lib/share";

export default function ConnectPage() {
  const [profile, setProfile, hydrated] = useLocalStorage<ProfileConfig>(STORAGE.profile, { handles: {} });
  const [draft, setDraft] = useState<ProfileConfig>(profile);
  const [origin, setOrigin] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  useEffect(() => {
    if (hydrated) setDraft(profile);
  }, [hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  const invalid = PLATFORMS.filter((p) => draft.handles[p.id] && !sanitizeHandle(draft.handles[p.id]));
  const clean: ProfileConfig = {
    name: draft.name?.trim() || undefined,
    handles: Object.fromEntries(PLATFORMS.map((p) => [p.id, sanitizeHandle(draft.handles[p.id]) ?? undefined]).filter(([, h]) => h)),
  };
  const q = profileQuery(clean);
  const share = `${origin}/p?${q}`;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Connect your profiles"
        sub="Public usernames only. No password, no sign-up, no email. Paste a username or a full profile URL."
      />
      <form
        className="card space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          setProfile(clean);
          setSaved(true);
        }}
      >
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Display name</span>
          <input
            className="input"
            maxLength={60}
            placeholder="Ada Lovelace"
            value={draft.name ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {PLATFORMS.map((p) => {
            const bad = invalid.some((i) => i.id === p.id);
            return (
              <label key={p.id} className="block">
                <span className="mb-1 flex items-center gap-1.5 text-sm font-medium">
                  <PlatformDot id={p.id} /> {p.name}
                  <span className="ml-auto text-xs font-normal text-ink-3">{p.kind === "dev" ? "projects" : p.kind === "cp" ? "contests" : "practice"}</span>
                </span>
                <input
                  className="input"
                  placeholder={p.placeholder}
                  aria-invalid={bad}
                  value={draft.handles[p.id] ?? ""}
                  onChange={(e) => setDraft((d) => ({ ...d, handles: { ...d.handles, [p.id]: e.target.value } }))}
                />
                {bad && <span className="mt-1 block text-xs text-[var(--critical-ink)]">That doesn&apos;t look like a valid username.</span>}
              </label>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="submit" className="btn btn-primary" disabled={!hasAnyHandle(clean.handles) || invalid.length > 0}>
            Save
          </button>
          <button type="button" className="btn" onClick={() => setDraft(DEMO_PROFILE)}>
            Fill with demo handles
          </button>
          {saved && (
            <>
              <Link href="/today" className="btn">
                Plan my day <ArrowRight size={14} aria-hidden />
              </Link>
              <Link href="/dashboard" className="btn">
                Open dashboard <ArrowRight size={14} aria-hidden />
              </Link>
            </>
          )}
        </div>
        <p className="flex items-start gap-2 text-xs text-ink-2">
          <ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden />
          Handles are saved to your account. Your public link carries them in the URL, so anyone can view your live stats without signing in.
        </p>
      </form>

      {hasAnyHandle(clean.handles) && (
        <div className="card mt-4 space-y-4 p-5">
          <div>
            <h2 className="text-sm font-semibold">Public portfolio link</h2>
            <p className="mb-2 text-xs text-ink-2">Recruiters and friends see live numbers. Nobody needs to log in to refresh them.</p>
            <div className="flex gap-2">
              <input className="input font-mono text-xs" readOnly value={share} aria-label="Public profile link" />
              <CopyButton text={share} label="Copy" />
            </div>
          </div>
          <div>
            <h2 className="text-sm font-semibold">README / portfolio card</h2>
            <p className="mb-2 text-xs text-ink-2">An SVG that stays current. Paste it into your GitHub profile README.</p>
            <div className="flex gap-2">
              <input className="input font-mono text-xs" readOnly value={`[![CodFollow stats](${origin}/api/card?${q})](${share})`} aria-label="README markdown" />
              <CopyButton text={`[![CodFollow stats](${origin}/api/card?${q})](${share})`} label="Copy" />
            </div>
            <p className="mt-2 text-xs text-ink-3">
              Add <code>&amp;theme=dark</code> for the dark variant.{" "}
              <a className="text-accent underline underline-offset-2" href={`/api/card?${q}`} target="_blank" rel="noreferrer">
                Preview card
              </a>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
