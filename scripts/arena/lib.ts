/**
 * Build-time helpers for the arena problem set: problem definition type, a seeded RNG for
 * hidden-test generators, and tiny input parsers used by the reference solutions.
 * Nothing here ships to the browser; scripts/arena/build.mts turns definitions into JSON.
 */
export type Difficulty = "Easy" | "Medium" | "Hard";
export type Size = "small" | "medium" | "large";

export interface ProblemDef {
  slug: string;
  title: string;
  difficulty: Difficulty;
  tags: string[];
  /** Per-test limit for JavaScript, in ms. Python gets a multiplier (see src/lib/arena/languages.ts). */
  timeLimitMs?: number;
  /** Light markup: blank line = paragraph, "- " = bullet, `code`, **bold**, 10^5 = superscript. */
  statement: string;
  input: string;
  output: string;
  constraints: string[];
  samples: { input: string; explanation: string }[];
  /** Hand-written hidden edge cases (inputs only; outputs come from `solve`). */
  edge: string[];
  /** Random hidden-test generator. Called for each entry of `plan` with a seeded RNG. */
  gen: (r: Rng, size: Size) => string;
  /** Override the default random-test plan. */
  plan?: Size[];
  /** Reference solution: full stdin in, full stdout out. */
  solve: (input: string) => string;
  /** Optional slow but obviously-correct solution, cross-checked in tests on small inputs. */
  brute?: (input: string) => string;
}

export const DEFAULT_PLAN: Size[] = ["small", "small", "small", "small", "medium", "medium", "medium", "large", "large"];

/** mulberry32: small, fast, deterministic. */
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 0x9e3779b9;
  }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Inclusive integer in [lo, hi]. */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  bool(p = 0.5): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  ints(n: number, lo: number, hi: number): number[] {
    return Array.from({ length: n }, () => this.int(lo, hi));
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  word(len: number, alphabet = "abcdefghijklmnopqrstuvwxyz"): string {
    let s = "";
    for (let i = 0; i < len; i++) s += alphabet[Math.floor(this.next() * alphabet.length)];
    return s;
  }
  /** k distinct integers from [lo, hi]. */
  distinct(k: number, lo: number, hi: number): number[] {
    const seen = new Set<number>();
    while (seen.size < k) seen.add(this.int(lo, hi));
    return [...seen];
  }
}

export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Whitespace tokenizer for reference solutions. */
export function reader(input: string) {
  const t = input.split(/\s+/).filter(Boolean);
  let i = 0;
  return {
    str: () => t[i++],
    num: () => Number(t[i++]),
    nums: (n: number) => Array.from({ length: n }, () => Number(t[i++])),
    left: () => t.length - i,
  };
}

/** Lines without the trailing newline (keeps inner empty lines). */
export function lines(input: string): string[] {
  const ls = input.replace(/\r/g, "").split("\n");
  while (ls.length && ls[ls.length - 1] === "") ls.pop();
  return ls;
}

/** Pick n for a size bucket. */
export const pickN = (r: Rng, size: Size, small: [number, number], medium: [number, number], large: [number, number]) =>
  size === "small" ? r.int(...small) : size === "medium" ? r.int(...medium) : r.int(...large);

export const join = (a: (number | string)[]) => a.join(" ");

/** Binary min-heap used by several reference solutions. */
export class MinHeap<T> {
  private a: T[] = [];
  constructor(private less: (x: T, y: T) => boolean) {}
  get size() {
    return this.a.length;
  }
  peek(): T | undefined {
    return this.a[0];
  }
  push(v: T) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop(): T | undefined {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}
