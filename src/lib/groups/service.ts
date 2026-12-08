import type { Client } from "@libsql/client";
import { ARENA_PROBLEMS } from "@/lib/arena/catalog";
import { getSheet } from "@/data/sheets";
import { externalSolves } from "./external";
import { buildFeed } from "./feed";
import { memberStats } from "./points";
import { listChallenges, listMembers, memberActivity, requireMember, storedExternalSolves } from "./repo";
import { mergeSolves, recentRows, refInfo, solvesFromActivity, toRow, type SolvedMap } from "./solved";
import type { Challenge, EverythingMatrix, GroupDetail, GroupMember, SheetMatrix, SourceStatus } from "./types";
import { ApiError } from "./validate";

/** Server-side composition of the group views. Pure logic lives in solved.ts / points.ts / feed.ts. */

const SOLVE_KINDS = ["sheet_tick", "sheet_untick", "arena_solve", "daily_done"] as const;

export function arenaDifficulty(slug: string): string | undefined {
  return ARENA_PROBLEMS.find((p) => p.slug === slug)?.difficulty;
}

export async function groupDetail(db: Client, groupId: string, userId: string): Promise<GroupDetail> {
  const { group } = await requireMember(db, groupId, userId);
  const members = await listMembers(db, groupId);
  const ids = members.map((m) => m.id);
  const events = await memberActivity(db, ids);
  const { stats, weekStart } = memberStats(events, ids, new Date(), arenaDifficulty);
  const lc = await storedExternalSolves(db, members, "leetcode");
  return { me: userId, group, members, stats, weekStart, feed: buildFeed(events, lc, 40) };
}

export async function groupSolvedMap(db: Client, members: GroupMember[], budgetMs: number): Promise<{ map: SolvedMap; sources: SourceStatus[] }> {
  const ids = members.map((m) => m.id);
  const [events, external] = await Promise.all([memberActivity(db, ids, { kinds: SOLVE_KINDS }), externalSolves(db, members, budgetMs)]);
  return { map: mergeSolves(solvesFromActivity(events), external.solves), sources: external.sources };
}

export async function sheetMatrix(db: Client, groupId: string, userId: string, sheetId: string): Promise<SheetMatrix> {
  await requireMember(db, groupId, userId);
  const sheet = getSheet(sheetId);
  if (!sheet) throw new ApiError(404, "Sheet not found");
  const members = await listMembers(db, groupId);
  const { map, sources } = await groupSolvedMap(db, members, 6000);
  return {
    sheet: {
      id: sheet.id,
      title: sheet.title,
      description: sheet.description,
      sections: sheet.sections.map((sec) => ({
        name: sec.name,
        rows: sec.problems.map((p) => {
          const r = refInfo(p.url);
          const key = r?.key ?? p.url;
          // Keep the sheet's own URL: it is what useSheetProgress records ticks under.
          return toRow(map.get(key), { key, url: p.url, title: p.title, difficulty: p.difficulty });
        }),
      })),
    },
    sources,
  };
}

export const EVERYTHING_DAYS = [7, 30, 90, 365] as const;

export async function everythingMatrix(db: Client, groupId: string, userId: string, days: number): Promise<EverythingMatrix> {
  await requireMember(db, groupId, userId);
  const d = (EVERYTHING_DAYS as readonly number[]).includes(days) ? days : 30;
  const members = await listMembers(db, groupId);
  const { map, sources } = await groupSolvedMap(db, members, 6000);
  const { rows, truncated } = recentRows(map, new Date(Date.now() - d * 86400_000).toISOString(), 300);
  return { days: d, rows, truncated, sources };
}

export async function groupChallenges(db: Client, groupId: string, userId: string): Promise<{ challenges: Challenge[]; sources: SourceStatus[] }> {
  await requireMember(db, groupId, userId);
  const [rows, members] = await Promise.all([listChallenges(db, groupId), listMembers(db, groupId)]);
  if (!rows.length) return { challenges: [], sources: [] };
  const { map, sources } = await groupSolvedMap(db, members, 4000);
  return {
    sources,
    challenges: rows.map((c) => {
      const r = refInfo(c.url);
      const row = toRow(r ? map.get(r.key) : undefined, { key: r?.key ?? c.url, url: r?.url ?? c.url, title: c.title });
      return { ...c, url: r?.url ?? c.url, ref: c.url, solvers: row.solvers };
    }),
  };
}
