import type { RunOutcome, Verdict } from "./types";

/**
 * Normalise program output for comparison: unify line endings, drop trailing whitespace on
 * every line and drop trailing blank lines. Leading whitespace and inner blank lines still count.
 */
export function normalizeOutput(s: string): string {
  const ls = s.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t\f\v]+$/, ""));
  while (ls.length && ls[ls.length - 1] === "") ls.pop();
  return ls.join("\n");
}

export function outputsMatch(got: string, expected: string): boolean {
  return normalizeOutput(got) === normalizeOutput(expected);
}

/** Verdict for one test given the runner outcome and the expected output. */
export function verdictFor(outcome: RunOutcome, expected: string): Verdict {
  switch (outcome.status) {
    case "tle":
      return "Time limit exceeded";
    case "re":
    case "unavailable":
      return "Runtime error";
    case "ce":
      return "Compilation error";
    default:
      return outputsMatch(outcome.stdout, expected) ? "Accepted" : "Wrong answer";
  }
}

/** Overall verdict of a batch: the first failure, or Accepted when everything passed. */
export function overallVerdict(verdicts: Verdict[]): Verdict {
  return verdicts.find((v) => v !== "Accepted") ?? "Accepted";
}

/** Short label used in history lists. */
export const VERDICT_SHORT: Record<Verdict, string> = {
  Accepted: "AC",
  "Wrong answer": "WA",
  "Time limit exceeded": "TLE",
  "Runtime error": "RE",
  "Compilation error": "CE",
};
