"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Crown, LogOut, RefreshCw, Trash2, UserMinus } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { Card } from "@/components/ui";
import { api, inviteLink } from "@/lib/groups/client";
import type { GroupDetail } from "@/lib/groups/types";
import { LIMITS } from "@/lib/groups/validate";
import { Initials } from "./shared";

export function SettingsTab({ detail, isOwner, onChanged }: { detail: GroupDetail; isOwner: boolean; onChanged: () => void }) {
  const router = useRouter();
  const { group, members, me } = detail;
  const owner = members.find((m) => m.id === group.ownerId);
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const leave = () =>
    confirm(
      isOwner && members.length > 1
        ? `Leave "${group.name}"? Ownership passes to the longest-standing member.`
        : isOwner
          ? `You're the only member: leaving deletes "${group.name}".`
          : `Leave "${group.name}"? You can rejoin with an invite link.`,
    ) &&
    run("leave", async () => {
      await api(`/api/groups/${group.id}/leave`, { method: "POST" });
      router.push("/groups");
    });

  return (
    <div className="grid max-w-4xl gap-4 lg:grid-cols-2">
      {isOwner ? (
        <>
          <Card title="Group details">
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void run("rename", async () => {
                  await api(`/api/groups/${group.id}`, { method: "PATCH", body: { name, description } });
                  onChanged();
                  setMsg("Saved.");
                });
              }}
            >
              <input className="input" value={name} maxLength={LIMITS.groupName} onChange={(e) => setName(e.target.value)} aria-label="Group name" />
              <textarea className="input min-h-16" value={description} maxLength={LIMITS.description} onChange={(e) => setDescription(e.target.value)} aria-label="Description" placeholder="Description (optional)" />
              <button className="btn btn-primary self-start" disabled={busy !== null || name.trim().length < LIMITS.groupNameMin}>
                Save
              </button>
            </form>
          </Card>

          <Card title="Invite">
            <p className="text-xs text-ink-2">Anyone with this link can join (up to {LIMITS.membersPerGroup} members). A new code stops the old link working.</p>
            <div className="mt-3 flex items-center gap-2">
              <code className="rounded-lg bg-surface-2 px-2.5 py-1.5 font-mono text-sm tracking-wider">{group.inviteCode}</code>
              <CopyButton text={inviteLink(group.inviteCode)} label="Copy link" />
            </div>
            <button
              className="btn mt-3"
              disabled={busy !== null}
              onClick={() =>
                confirm("Make a new invite code? The current link stops working.") &&
                run("invite", async () => {
                  await api(`/api/groups/${group.id}/invite`, { method: "POST" });
                  onChanged();
                })
              }
            >
              <RefreshCw size={14} aria-hidden /> New invite code
            </button>
          </Card>

          <Card title={`Members (${members.length}/${LIMITS.membersPerGroup})`} className="lg:col-span-2">
            <ul className="divide-y divide-[var(--border)]">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                  <Initials name={m.name} highlight={m.id === me} />
                  <span className="font-medium">{m.name}</span>
                  {m.id === me && <span className="text-xs text-ink-3">(you)</span>}
                  {m.role === "owner" && (
                    <span className="chip !py-0">
                      <Crown size={11} aria-hidden /> Owner
                    </span>
                  )}
                  <span className="text-xs text-ink-3">joined {new Date(m.joinedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                  {m.id !== me && (
                    <button
                      className="btn ml-auto !py-1 text-xs"
                      disabled={busy !== null}
                      onClick={() =>
                        confirm(`Remove ${m.name} from the group?`) &&
                        run(`rm-${m.id}`, async () => {
                          await api(`/api/groups/${group.id}/members/${m.id}`, { method: "DELETE" });
                          onChanged();
                        })
                      }
                    >
                      <UserMinus size={13} aria-hidden /> Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : (
        <Card title="Group details" className="lg:col-span-2">
          <p className="text-sm text-ink-2">
            Only the owner{owner ? `, ${owner.name},` : ""} can rename the group, change the invite code or remove members. Anyone can share the invite link from the top of the page.
          </p>
        </Card>
      )}

      <Card title="Leave or delete" className="lg:col-span-2">
        <p className="text-xs text-ink-2">Leaving removes you from this group. Your own progress stays in your browser and in any other groups you&apos;re in.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn" disabled={busy !== null} onClick={leave}>
            <LogOut size={14} aria-hidden /> Leave group
          </button>
          {isOwner && (
            <button
              className="btn"
              disabled={busy !== null}
              onClick={() =>
                prompt(`This deletes "${group.name}" for all ${members.length} members, with its challenges. Type the group name to confirm.`)?.trim() === group.name &&
                run("delete", async () => {
                  await api(`/api/groups/${group.id}`, { method: "DELETE" });
                  router.push("/groups");
                })
              }
            >
              <Trash2 size={14} aria-hidden /> Delete group
            </button>
          )}
        </div>
      </Card>
      {msg && (
        <p role="status" className="text-xs text-ink-2 lg:col-span-2">
          {msg}
        </p>
      )}
    </div>
  );
}
