export type PlatformId =
  | "codeforces"
  | "leetcode"
  | "gfg"
  | "codechef"
  | "atcoder"
  | "hackerrank"
  | "github";

export type PlatformKind = "dsa" | "cp" | "dev";

/** One rated contest a user took part in. */
export interface ContestEntry {
  platform: PlatformId;
  name: string;
  /** ISO timestamp of the contest start (or end, when that is all the platform exposes). */
  date: string;
  rating: number;
  rank?: number;
}

export interface Badge {
  name: string;
  icon?: string;
  detail?: string;
}

export interface Repo {
  name: string;
  url: string;
  description?: string;
  stars: number;
  forks: number;
  language?: string;
}

export interface Rating {
  current: number;
  max: number;
  title?: string;
  globalRank?: number;
  topPercent?: number;
}

/** Every platform adapter returns this shape, so the aggregator never needs to know a site's quirks. */
export interface PlatformStats {
  platform: PlatformId;
  handle: string;
  profileUrl: string;
  ok: boolean;
  error?: string;
  displayName?: string;
  avatar?: string;
  /** Unique problems solved (0 for dev platforms). */
  solved: number;
  difficulty?: { easy: number; medium: number; hard: number };
  rating?: Rating;
  contests: ContestEntry[];
  /** YYYY-MM-DD (UTC) -> number of submissions / contributions that day. */
  calendar: Record<string, number>;
  /** Raw platform tag -> problems solved with that tag. */
  topics: Record<string, number>;
  badges: Badge[];
  /** Solved problems keyed by the platform's own problem rating (Codeforces / AtCoder). */
  problemRatings?: Record<string, number>;
  /** Highlighted repositories (GitHub only). */
  repos?: Repo[];
  extras?: Record<string, number | string>;
  fetchedAt: string;
}

export type Handles = Partial<Record<PlatformId, string>>;
