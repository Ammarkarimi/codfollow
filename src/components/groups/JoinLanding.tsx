"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, UsersRound } from "lucide-react";
import { api, useIdentity } from "@/lib/groups/client";
import type { InvitePreview } from "@/lib/groups/types";
import { IdentitySetup, PRIVACY_NOTE } from "./IdentityCard";
import { ErrorNote, Spinner } from "./shared";

/** Invite landing: preview the group, create an identity if needed, join, go to the group. */
export function JoinLanding({ code }: { code: string }) {
  const router = useRouter();
  const { identity, hydrated } = useIdentity();
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    api<{ group: InvitePreview }>(`/api/groups/join?code=${encodeURIComponent(code)}`, { token: null })
      .then((r) => setPreview(r.group))
      .catch((e) => setError((e as Error).message));
  }, [code]);

  const join = async () => {
    setJoining(true);
    setError(null);
    try {
      const { groupId } = await api<{ groupId: string }>("/api/groups/join", { method: "POST", body: { code } });
      router.replace(`/groups/${groupId}`);
    } catch (e) {
      setError((e as Error).message);
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg py-6">
      <Link href="/groups" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">
        <ArrowLeft size={12} aria-hidden /> Groups
      </Link>
      {error && !preview ? (
        <ErrorNote error={error} />
      ) : !preview || !hydrated ? (
        <div className="card p-6">
          <Spinner label="Opening invite" />
        </div>
      ) : (
        <div className="card p-6">
          <div className="text-xs text-ink-2">You&apos;re invited to join</div>
          <h1 className="mt-1 flex items-center gap-2 text-xl font-semibold tracking-tight">
            <UsersRound size={18} className="text-accent" aria-hidden /> {preview.name}
          </h1>
          {preview.description && <p className="mt-1 text-sm text-ink-2">{preview.description}</p>}
          <p className="mt-2 text-xs text-ink-3 tabular">
            {preview.memberCount} member{preview.memberCount === 1 ? "" : "s"}
          </p>
          <div className="mt-5 border-t border-line pt-4">
            {preview.full ? (
              <p className="text-sm text-ink-2">This group is full. Ask the owner to make room.</p>
            ) : identity ? (
              <>
                <button className="btn btn-primary" onClick={join} disabled={joining}>
                  {joining ? "Joining…" : `Join as ${identity.name}`}
                </button>
                <p className="mt-2 text-xs text-ink-3">{PRIVACY_NOTE}</p>
              </>
            ) : (
              <>
                <p className="mb-3 text-sm">Pick the name your friends will see.</p>
                <IdentitySetup cta="Join group" onDone={() => void join()} />
              </>
            )}
            {error && (
              <p role="alert" className="mt-2 text-xs text-ink-2">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
