/** All calendars are keyed by UTC calendar day so platforms line up regardless of server zone. */
export function dayKey(d: Date | number): string {
  const date = typeof d === "number" ? new Date(d) : d;
  return date.toISOString().slice(0, 10);
}

export const dayKeyFromEpochSeconds = (s: number) => dayKey(s * 1000);

export function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dayKey(d);
}

export function todayKey(now: Date = new Date()): string {
  return dayKey(now);
}

export function mergeCalendars(...cals: Record<string, number>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const cal of cals) for (const [k, v] of Object.entries(cal)) if (v > 0) out[k] = (out[k] ?? 0) + v;
  return out;
}

/** Normalise a "YYYY-M-D" style date into YYYY-MM-DD. */
export function padDay(raw: string): string | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}
