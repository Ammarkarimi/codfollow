"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, BellOff, CalendarPlus, Download, ExternalLink, Rss } from "lucide-react";
import type { ContestFeed } from "@/lib/contests";
import { googleCalendarUrl, toIcs, type UpcomingContest } from "@/lib/ics";
import { PLATFORM_BY_ID, PLATFORMS } from "@/lib/platforms/meta";
import type { PlatformId } from "@/lib/types";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { CopyButton } from "./CopyButton";
import { PlatformDot } from "./PlatformDot";
import { PageHeader } from "./ui";

const CONTEST_PLATFORMS = PLATFORMS.filter((p) => ["codeforces", "leetcode", "codechef", "atcoder"].includes(p.id));

function countdown(ms: number): string {
  if (ms <= 0) return "live now";
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  return d ? `in ${d}d ${h}h` : h ? `in ${h}h ${mm}m` : `in ${mm}m`;
}

const fmtDuration = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h >= 24 ? `${Math.round(h / 24)} days` : `${h ? `${h}h` : ""}${m ? ` ${m}m` : ""}`.trim();
};

function downloadIcs(c: UpcomingContest) {
  const blob = new Blob([toIcs([c], { reminderMinutes: 30 })], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${c.id}.ics`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function ContestBoard({ initial }: { initial: ContestFeed }) {
  const [feed, setFeed] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [selected, setSelected] = useState<Set<PlatformId>>(new Set(CONTEST_PLATFORMS.map((p) => p.id)));
  const [windowDays, setWindowDays] = useState<number>(14);
  const [remind, setRemind] = useState(30);
  const [reminders, setReminders] = useLocalStorage<string[]>(STORAGE.reminders, []);
  const [origin, setOrigin] = useState("");
  // Times are shown in the viewer's zone, which the server can't know: render the list after mount.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setOrigin(window.location.origin);
    const t = setInterval(() => setNow(Date.now()), 30_000);
    // Refresh in the background if the server copy is older than 30 minutes.
    if (Date.now() - new Date(initial.fetchedAt).getTime() > 30 * 60_000)
      fetch("/api/contests").then((r) => r.json()).then(setFeed).catch(() => {});
    return () => clearInterval(t);
  }, [initial.fetchedAt]);

  // In-tab reminders: fire a notification 15 minutes before a starred contest.
  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const timers = feed.contests
      .filter((c) => reminders.includes(c.id))
      .map((c) => {
        const ms = new Date(c.start).getTime() - 15 * 60_000 - Date.now();
        return ms > 0 && ms < 2 ** 31 - 1 ? setTimeout(() => new Notification(`${c.name} starts in 15 minutes`, { body: c.url }), ms) : null;
      });
    return () => timers.forEach((t) => t && clearTimeout(t));
  }, [feed, reminders]);

  const visible = useMemo(
    () =>
      feed.contests.filter(
        (c) => selected.has(c.platform) && (windowDays === 0 || new Date(c.start).getTime() - now < windowDays * 86400_000),
      ),
    [feed, selected, windowDays, now],
  );

  const groups = useMemo(() => {
    const m = new Map<string, UpcomingContest[]>();
    for (const c of visible) {
      const day = new Date(c.start).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
      m.set(day, [...(m.get(day) ?? []), c]);
    }
    return [...m.entries()];
  }, [visible]);

  const keys = CONTEST_PLATFORMS.filter((p) => selected.has(p.id)).map((p) => p.key).join(",");
  const feedUrl = `${origin}/api/contests/ics?p=${keys}${remind ? `&remind=${remind}` : ""}`;
  const webcal = feedUrl.replace(/^https?:/, "webcal:");

  const toggleReminder = async (id: string) => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
    setReminders((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  };

  return (
    <div>
      <PageHeader title="Contest calendar" sub={`${feed.contests.length} upcoming contests from Codeforces, LeetCode, CodeChef and AtCoder · times in your local zone`} />

      {/* Filters: one row, scoping the list below */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {CONTEST_PLATFORMS.map((p) => {
          const on = selected.has(p.id);
          return (
            <button
              key={p.id}
              aria-pressed={on}
              className={`chip !py-1 ${on ? "!border-accent !bg-accent-soft !text-ink" : "opacity-70"}`}
              onClick={() =>
                setSelected((s) => {
                  const n = new Set(s);
                  if (n.has(p.id)) n.delete(p.id);
                  else n.add(p.id);
                  return n;
                })
              }
            >
              <PlatformDot id={p.id} /> {p.name}
            </button>
          );
        })}
        <select className="input ml-auto !w-auto !py-1" value={windowDays} onChange={(e) => setWindowDays(Number(e.target.value))} aria-label="Time window">
          <option value={1}>Next 24 hours</option>
          <option value={7}>Next 7 days</option>
          <option value={14}>Next 14 days</option>
          <option value={0}>All upcoming</option>
        </select>
      </div>

      {feed.failed.length > 0 && (
        <p className="mb-3 text-xs text-ink-2">Couldn&apos;t reach {feed.failed.map((f) => PLATFORM_BY_ID[f].name).join(", ")} just now. Their contests will reappear on the next refresh.</p>
      )}

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          {!mounted && <div className="card p-8 text-center text-sm text-ink-2">Loading contests…</div>}
          {mounted && groups.length === 0 && <div className="card p-8 text-center text-sm text-ink-2">No contests match these filters.</div>}
          {mounted && groups.map(([day, list]) => (
            <section key={day}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-2">{day}</h2>
              <ul className="card divide-y divide-[var(--border)]">
                {list.map((c) => {
                  const start = new Date(c.start).getTime();
                  const live = start <= now;
                  const starred = reminders.includes(c.id);
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 p-3.5">
                      <div className="w-20 shrink-0 text-sm tabular">
                        {new Date(c.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                        <div className="text-xs text-ink-3">{fmtDuration(c.durationSec)}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <a href={c.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm font-medium hover:underline">
                          <PlatformDot id={c.platform} /> <span className="truncate">{c.name}</span>
                          <ExternalLink size={12} className="shrink-0 text-ink-3" aria-hidden />
                        </a>
                        <div className="mt-0.5 text-xs text-ink-2">
                          {PLATFORM_BY_ID[c.platform].name} ·{" "}
                          <span className={live ? "font-medium text-[var(--good-ink)]" : ""}>{countdown(start - now)}</span>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <button className="btn !px-2" onClick={() => toggleReminder(c.id)} aria-pressed={starred} title={starred ? "Remove reminder" : "Remind me 15 min before (while a CodFollow tab is open)"}>
                          {starred ? <Bell size={14} className="text-accent" aria-label="Reminder on" /> : <BellOff size={14} aria-label="Reminder off" />}
                        </button>
                        <a className="btn !px-2" href={googleCalendarUrl(c)} target="_blank" rel="noreferrer" title="Add to Google Calendar">
                          <CalendarPlus size={14} aria-label="Add to Google Calendar" />
                        </a>
                        <button className="btn !px-2" onClick={() => downloadIcs(c)} title="Download .ics">
                          <Download size={14} aria-label="Download calendar file" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <aside className="space-y-4">
          <div className="card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Rss size={15} aria-hidden /> Subscribe in your calendar
            </h2>
            <p className="mt-1 text-xs text-ink-2">
              A live feed of the platforms selected on the left. Google Calendar, Apple Calendar and Outlook re-check it on their own, so new contests show up without you opening this page.
            </p>
            <label className="mt-3 block text-xs text-ink-2">
              Reminder before start
              <select className="input mt-1" value={remind} onChange={(e) => setRemind(Number(e.target.value))}>
                <option value={0}>None</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>1 hour</option>
                <option value={1440}>1 day</option>
              </select>
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <a className="btn btn-primary" href={webcal}>Subscribe</a>
              <CopyButton text={feedUrl} label="Copy feed URL" />
            </div>
            <p className="mt-2 text-xs text-ink-3">Google Calendar: Other calendars → From URL → paste the feed URL.</p>
          </div>
          <div className="card p-4 text-xs text-ink-2">
            <strong className="text-ink">Bell reminders</strong> show a browser notification 15 minutes before start while any CodFollow tab is open. For reminders on your phone, subscribe to the calendar feed.
          </div>
        </aside>
      </div>
    </div>
  );
}
