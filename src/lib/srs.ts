/**
 * Spaced repetition for solved problems (SM-2 variant).
 * Grade after re-solving: 0 = forgot, 1 = hard, 2 = good, 3 = easy.
 */
export interface SrsState {
  ease: number;
  interval: number; // days
  reps: number;
  due: string; // YYYY-MM-DD
  lapses: number;
}

export type Grade = 0 | 1 | 2 | 3;

const DAY = 86400_000;
const key = (d: Date) => d.toISOString().slice(0, 10);

export function initialSrs(now = new Date()): SrsState {
  return { ease: 2.5, interval: 0, reps: 0, due: key(new Date(now.getTime() + DAY)), lapses: 0 };
}

export function review(state: SrsState, grade: Grade, now = new Date()): SrsState {
  // SM-2 quality on a 0–5 scale.
  const q = [1, 3, 4, 5][grade];
  let { ease, interval, reps, lapses } = state;
  if (grade === 0) {
    reps = 0;
    interval = 1;
    lapses += 1;
  } else {
    reps += 1;
    if (reps === 1) interval = grade === 1 ? 1 : grade === 2 ? 3 : 5;
    else if (reps === 2) interval = grade === 1 ? Math.max(2, Math.round(interval * 1.2)) : grade === 2 ? 7 : 12;
    else interval = Math.round(interval * (grade === 1 ? 1.2 : grade === 2 ? ease : ease * 1.3));
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  interval = Math.min(interval, 365);
  return { ease: Math.round(ease * 100) / 100, interval, reps, lapses, due: key(new Date(now.getTime() + interval * DAY)) };
}

export const isDue = (s: SrsState, today = key(new Date())) => s.due <= today;
