"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Crown, LogIn, Plus, UsersRound } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { api, useIdentity } from "@/lib/groups/client";
import type { GroupInfo, GroupSummary } from "@/lib/groups/types";
import { LIMITS, normaliseInviteCode } from "@/lib/groups/validate";
import { IdentityCard, IdentitySetup } from "./IdentityCard";
import { ErrorNote, Spinner, useApiGet } from "./shared";

const SUB = "Practise with friends: see who solved which problem, compare the week, and pick what to solve next together.";

export function GroupsHome() {
  const { identity, hydrated } = useIdentity();
  const { data, error, loading, reload } = useApiGet<{ groups: GroupSummary[] }>(identity ? `/api/groups?u=${identity.userId}` : null);

  if (!hydrated) return <PageHeader title="Groups" sub={SUB} />;

  if (!identity)
    return (
      <div>
        <PageHeader title="Groups" sub={SUB} />
        <div className="card max-w-xl p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <UsersRound size={15} aria-hidden /> Choose how friends will see you
          </h2>
          <p className="mb-3 mt-1 text-xs text-ink-2">One step, then create a group or join one with an invite code.</p>
          <IdentitySetup />
        </div>
      </div>
    );

  const groups = data?.groups ?? [];
  return (
    <div>
      <PageHeader title="Groups" sub={SUB} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <div className="mb-2 flex items-center gap-2">
            <h2 className="text-sm font-semibold">Your groups</h2>
            {loading && <Spinner />}
            <span className="ml-auto text-xs text-ink-3 tabular">
              {groups.length}/{LIMITS.groupsPerUser}
            </span>
          </div>
          {error ? (
            <ErrorNote error={error.message} onRetry={reload} />
          ) : data && !groups.length ? (
            <div className="card p-8 text-center text-sm text-ink-2">
              You&apos;re not in a group yet. Create one and send the invite link to friends, or paste a code you were given.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {groups.map((g) => (
                <Link key={g.id} href={`/groups/${g.id}`} className="card block p-4 transition-colors hover:border-[var(--accent)]">
                  <div className="flex items-center gap-2">
                    <UsersRound size={16} className="text-accent" aria-hidden />
                    <span className="font-medium">{g.name}</span>
                    {g.role === "owner" && (
                      <span className="chip ml-auto !py-0">
                        <Crown size={11} aria-hidden /> Owner
                      </span>
                    )}
                  </div>
                  {g.description && <p className="mt-1 line-clamp-2 text-xs text-ink-2">{g.description}</p>}
                  <div className="mt-2 text-xs text-ink-3 tabular">
                    {g.memberCount} member{g.memberCount === 1 ? "" : "s"}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-4">
          <CreateGroup disabled={groups.length >= LIMITS.groupsPerUser} />
          <JoinByCode />
          <IdentityCard identity={identity} />
        </div>
      </div>
    </div>
  );
}

function CreateGroup({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const { group } = await api<{ group: GroupInfo }>("/api/groups", { method: "POST", body: { name, description } });
          router.push(`/groups/${group.id}`);
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Plus size={15} aria-hidden /> Create a group
      </h2>
      <input className="input mt-3" placeholder="Group name, e.g. DSA buddies" value={name} maxLength={LIMITS.groupName} onChange={(e) => setName(e.target.value)} aria-label="Group name" />
      <textarea
        className="input mt-2 min-h-16"
        placeholder="What are you working on? (optional)"
        value={description}
        maxLength={LIMITS.description}
        onChange={(e) => setDescription(e.target.value)}
        aria-label="Description"
      />
      <button className="btn btn-primary mt-2" disabled={busy || disabled || name.trim().length < LIMITS.groupNameMin}>
        {busy ? "Creating…" : "Create group"}
      </button>
      {disabled && <p className="mt-2 text-xs text-ink-3">You&apos;re in {LIMITS.groupsPerUser} groups, the maximum. Leave one to create another.</p>}
      {error && (
        <p role="alert" className="mt-2 text-xs text-ink-2">
          {error}
        </p>
      )}
    </form>
  );
}

function JoinByCode() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const c = normaliseInviteCode(code);
        if (!c) return setError("Invite codes are 8 letters and digits, like K7MP2QXA.");
        setBusy(true);
        setError(null);
        try {
          const { groupId } = await api<{ groupId: string }>("/api/groups/join", { method: "POST", body: { code: c } });
          router.push(`/groups/${groupId}`);
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <LogIn size={15} aria-hidden /> Join with a code
      </h2>
      <div className="mt-3 flex gap-2">
        <input className="input font-mono uppercase" placeholder="Code or invite link" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Invite code or link" autoComplete="off" />
        <button className="btn shrink-0" disabled={busy || !code.trim()}>
          {busy ? "Joining…" : "Join"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-ink-2">
          {error}
        </p>
      )}
    </form>
  );
}
