import type { PlatformId } from "./types";

export interface UpcomingContest {
  id: string;
  platform: PlatformId;
  name: string;
  url: string;
  /** ISO start time (UTC). */
  start: string;
  durationSec: number;
}

// ---------- iCalendar ----------

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsEscape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** RFC 5545 lines must be folded at 75 octets. */
const bytes = (s: string) => new TextEncoder().encode(s).length;

function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (bytes(rest) > 75) {
    let cut = 75;
    while (bytes(rest.slice(0, cut)) > 75) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}

export function toIcs(contests: UpcomingContest[], opts: { reminderMinutes?: number; now?: Date } = {}): string {
  const stamp = icsDate(opts.now ?? new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CodFollow//Contest Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Coding contests (CodFollow)",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
  ];
  for (const c of contests) {
    const start = new Date(c.start);
    const end = new Date(start.getTime() + Math.max(c.durationSec, 60) * 1000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${c.id}@codfollow`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(end)}`,
      `SUMMARY:${icsEscape(c.name)}`,
      `URL:${c.url}`,
      `DESCRIPTION:${icsEscape(`${c.url}\nAdded by CodFollow`)}`,
    );
    if (opts.reminderMinutes)
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(c.name)}`, `TRIGGER:-PT${opts.reminderMinutes}M`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function googleCalendarUrl(c: UpcomingContest): string {
  const start = new Date(c.start);
  const end = new Date(start.getTime() + c.durationSec * 1000);
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: c.name,
    dates: `${icsDate(start)}/${icsDate(end)}`,
    details: c.url,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
