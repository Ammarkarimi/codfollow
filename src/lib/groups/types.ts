import type { ActivityKind } from "@/lib/activity";
import type { Handles } from "@/lib/types";

/** Shapes shared by the groups API and its client. No emails, no passwords: a display name, public handles and activity. */

export interface PublicUser {
  id: string;
  name: string;
  handles: Handles;
  createdAt: string;
}

/** Kept in localStorage "cf:identity". The token is the "device key". */
export interface Identity {
  userId: string;
  token: string;
  name: string;
}

export type Role = "owner" | "member";

export interface GroupInfo {
  id: string;
  name: string;
  description: string;
  inviteCode: string;
  ownerId: string;
  createdAt: string;
}

export interface GroupSummary extends GroupInfo {
  role: Role;
  memberCount: number;
}

export interface GroupMember {
  id: string;
  name: string;
  handles: Handles;
  role: Role;
  joinedAt: string;
}

export interface MemberStats {
  userId: string;
  weekPoints: number;
  allTimePoints: number;
  weekSolves: number;
  totalSolves: number;
  /** Consecutive active UTC days ending today (or yesterday, if today has no activity yet). */
  streak: number;
  lastActiveAt?: string;
}

export type SolveSource = "codfollow" | "codeforces" | "leetcode";

export interface FeedItem {
  userId: string;
  kind: ActivityKind | "external";
  ref: string;
  /** Link to open the problem (canonical URL, or /arena/<slug>). */
  url: string;
  title: string;
  at: string;
  source: SolveSource;
  meta?: Record<string, string | number | boolean>;
}

export interface GroupDetail {
  me: string;
  group: GroupInfo;
  members: GroupMember[];
  stats: MemberStats[];
  feed: FeedItem[];
  weekStart: string;
}

export interface SolverInfo {
  userId: string;
  /** Earliest known solve time (ISO), when the source exposes one. */
  at?: string;
  /** Every source that reported this solve, e.g. ["codfollow", "leetcode"]. */
  sources: SolveSource[];
}

export interface SolvedRow {
  key: string;
  url: string;
  title: string;
  difficulty?: string;
  solvers: SolverInfo[];
  /** Latest known solve time across members (ISO), when known. */
  lastAt?: string;
}

export interface SourceStatus {
  userId: string;
  source: "codeforces" | "leetcode";
  handle: string;
  state: "ok" | "error" | "pending";
  count?: number;
  error?: string;
}

export interface SheetMatrix {
  sheet: { id: string; title: string; description: string; sections: { name: string; rows: SolvedRow[] }[] };
  sources: SourceStatus[];
}

export interface EverythingMatrix {
  days: number;
  rows: SolvedRow[];
  truncated: boolean;
  sources: SourceStatus[];
}

export interface Challenge {
  id: string;
  groupId: string;
  /** Stored ref: canonical problem URL or "arena:<slug>" (what a tick records). */
  ref: string;
  /** Link to open it. */
  url: string;
  title: string;
  setBy: string;
  createdAt: string;
  endsAt: string | null;
  solvers: SolverInfo[];
}

export interface InvitePreview {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  full: boolean;
}

export const GROUP_TABS = ["overview", "solved", "challenges", "settings"] as const;
export type GroupTab = (typeof GROUP_TABS)[number];
