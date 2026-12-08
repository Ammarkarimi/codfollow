"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, LayoutDashboard, Settings, Swords, Table2, UsersRound } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { PageHeader } from "@/components/ui";
import type { SheetSummary } from "@/data/sheets";
import { inviteLink, useIdentity } from "@/lib/groups/client";
import type { GroupDetail, GroupTab } from "@/lib/groups/types";
import { ChallengesTab } from "./ChallengesTab";
import { IdentitySetup } from "./IdentityCard";
import { OverviewTab } from "./OverviewTab";
import { SettingsTab } from "./SettingsTab";
import { ErrorNote, Spinner, useApiGet } from "./shared";
import { SolvedTab } from "./SolvedTab";

const TABS: { id: GroupTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "solved", label: "Solved by whom", icon: Table2 },
  { id: "challenges", label: "Challenges", icon: Swords },
  { id: "settings", label: "Settings", icon: Settings },
];

export function GroupView({ id, sheets, initialTab }: { id: string; sheets: SheetSummary[]; initialTab: GroupTab }) {
  const { identity, hydrated } = useIdentity();
  const [tab, setTab] = useState<GroupTab>(initialTab);
  const { data, error, loading, reload } = useApiGet<GroupDetail>(identity ? `/api/groups/${id}?u=${identity.userId}` : null);

  // Live-ish: refresh the overview every 30 s while the page is visible.
  useEffect(() => {
    if (!identity) return;
    const t = setInterval(() => document.visibilityState === "visible" && void reload(), 30_000);
    return () => clearInterval(t);
  }, [identity, reload]);

  const select = (t: GroupTab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    window.history.replaceState(window.history.state, "", url);
  };

  if (!hydrated) return null;
  if (!identity)
    return (
      <div className="mx-auto max-w-lg py-6">
        <div className="card p-6">
          <h1 className="text-lg font-semibold">Sign in to see this group</h1>
          <p className="mb-4 mt-1 text-sm text-ink-2">Group pages are visible to members only. If you joined on another device, use your device key; new here? Ask for an invite link.</p>
          <IdentitySetup />
        </div>
      </div>
    );

  if (error && !data)
    return (
      <div className="max-w-2xl">
        <BackLink />
        <ErrorNote error={error.status === 404 ? "This group doesn't exist, or you're not a member. Ask a member for an invite link." : error.message} onRetry={error.status === 404 ? undefined : reload} />
      </div>
    );
  if (!data)
    return (
      <div>
        <BackLink />
        <Spinner label="Loading group" />
      </div>
    );

  const { group, members } = data;
  const isOwner = group.ownerId === data.me;
  return (
    <div>
      <BackLink />
      <PageHeader title={group.name} sub={group.description || undefined}>
        <span className="chip self-center tabular">
          <UsersRound size={12} aria-hidden /> {members.length} member{members.length === 1 ? "" : "s"}
        </span>
        <CopyButton text={inviteLink(group.inviteCode)} label="Copy invite link" className="btn btn-primary" />
      </PageHeader>

      <div role="tablist" aria-label="Group sections" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(({ id: t, label, icon: Icon }) => (
          <button
            key={t}
            role="tab"
            id={`tab-${t}`}
            aria-selected={tab === t}
            aria-controls={`panel-${t}`}
            onClick={() => select(t)}
            className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors ${
              tab === t ? "border-[var(--accent)] font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink"
            }`}
          >
            <Icon size={14} aria-hidden /> {label}
          </button>
        ))}
        {loading && (
          <span className="ml-auto self-center">
            <Spinner label="Updating" />
          </span>
        )}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "overview" && <OverviewTab detail={data} />}
        {tab === "solved" && <SolvedTab detail={data} sheets={sheets} />}
        {tab === "challenges" && <ChallengesTab detail={data} />}
        {tab === "settings" && <SettingsTab detail={data} isOwner={isOwner} onChanged={reload} />}
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/groups" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">
      <ArrowLeft size={12} aria-hidden /> All groups
    </Link>
  );
}
