import { chronological, refInfo, solvesFromActivity, type ActivityLike, type Solve } from "./solved";
import type { FeedItem } from "./types";

export const FEED_KINDS = ["sheet_tick", "arena_solve", "daily_done", "mock_done"] as const;

/**
 * The group's activity feed, newest first. A problem appears once per member (re-ticks and
 * re-solves don't spam the feed), ticks that were later undone are dropped, and public
 * platform solves fill in what was solved outside CodFollow.
 */
export function buildFeed(events: ActivityLike[], external: Solve[], limit = 40): FeedItem[] {
  const ticked = new Set(solvesFromActivity(events.filter((e) => e.kind === "sheet_tick" || e.kind === "sheet_untick")).map((x) => `${x.userId}|${x.key}`));
  const latest = new Map<string, FeedItem>();
  const items: FeedItem[] = [];
  for (const e of chronological(events)) {
    if (!(FEED_KINDS as readonly string[]).includes(e.kind)) continue;
    const r = refInfo(e.ref);
    const item: FeedItem = {
      userId: e.userId,
      kind: e.kind as FeedItem["kind"],
      ref: e.ref,
      url: r?.url ?? e.ref,
      title: e.title || r?.guessTitle || "a problem",
      at: e.at,
      source: "codfollow",
      ...(e.meta ? { meta: e.meta } : {}),
    };
    if (e.kind === "mock_done") {
      items.push(item);
      continue;
    }
    const id = `${e.userId}|${r?.key ?? e.ref}|${e.kind === "daily_done" ? e.at.slice(0, 10) : ""}`;
    if (e.kind === "sheet_tick" && !ticked.has(`${e.userId}|${r?.key}`)) continue;
    if (e.kind === "sheet_tick") latest.set(id, item); // keep the tick that stuck
    else if (!latest.has(id)) latest.set(id, item); // first solve
  }
  items.push(...latest.values());
  const seen = new Set(items.map((i) => `${i.userId}|${refInfo(i.ref)?.key ?? i.ref}`));
  for (const x of external) {
    if (!x.at || seen.has(`${x.userId}|${x.key}`)) continue;
    items.push({ userId: x.userId, kind: "external", ref: x.url, url: x.url, title: x.title, at: x.at, source: x.source });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
