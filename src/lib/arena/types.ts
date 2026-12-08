/** Shapes of the arena data (src/data/arena/problems.json) and of judging results. */
export type ArenaDifficulty = "Easy" | "Medium" | "Hard";

export interface ArenaTest {
  input: string;
  output: string;
}

export interface ArenaSample extends ArenaTest {
  explanation: string;
}

export interface ArenaProblem {
  slug: string;
  title: string;
  difficulty: ArenaDifficulty;
  tags: string[];
  /** Per-test limit for JavaScript; other languages scale it (see languages.ts). */
  timeLimitMs: number;
  statement: string;
  input: string;
  output: string;
  constraints: string[];
  samples: ArenaSample[];
  /** Hidden tests: hand-written edge cases plus seeded random ones. */
  tests: ArenaTest[];
}

export type ArenaLanguage = "javascript" | "python" | "cpp" | "java";

export type Verdict = "Accepted" | "Wrong answer" | "Time limit exceeded" | "Runtime error" | "Compilation error";

/** What a runner reports for one execution. */
export interface RunOutcome {
  status: "ok" | "tle" | "re" | "ce" | "unavailable";
  stdout: string;
  stderr: string;
  timeMs: number;
  /** Runtime / compile error text, or why the run could not happen. */
  message?: string;
}

export interface TestResult {
  /** 1-based position within its group (sample n / test n). */
  index: number;
  hidden: boolean;
  verdict: Verdict;
  timeMs: number;
  /** Only filled for samples and custom runs. Hidden tests never leak their data. */
  input?: string;
  expected?: string;
  got?: string;
  stderr?: string;
  message?: string;
}
