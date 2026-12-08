import type { ArenaLanguage } from "./types";

export interface LanguageInfo {
  id: ArenaLanguage;
  label: string;
  /** "browser" runs in a Web Worker; "judge" needs the self-hosted judge behind /api/run. */
  runtime: "browser" | "judge";
  /** Multiplier on the problem's time limit (interpreted / JIT-warmup languages get more). */
  timeFactor: number;
}

export const ARENA_LANGUAGES: LanguageInfo[] = [
  { id: "javascript", label: "JavaScript", runtime: "browser", timeFactor: 1 },
  { id: "python", label: "Python 3", runtime: "browser", timeFactor: 3 },
  { id: "cpp", label: "C++17", runtime: "judge", timeFactor: 1 },
  { id: "java", label: "Java", runtime: "judge", timeFactor: 2 },
];

export const LANGUAGE_BY_ID = Object.fromEntries(ARENA_LANGUAGES.map((l) => [l.id, l])) as Record<ArenaLanguage, LanguageInfo>;

export const isArenaLanguage = (x: unknown): x is ArenaLanguage => typeof x === "string" && x in LANGUAGE_BY_ID;

export const timeLimitFor = (baseMs: number, lang: ArenaLanguage) => Math.round(baseMs * LANGUAGE_BY_ID[lang].timeFactor);

/** Starter code: read all of stdin, parse tokens, print the answer. */
export const STARTERS: Record<ArenaLanguage, string> = {
  javascript: `// Read the whole input, split it into tokens, print with console.log.
const data = require("fs").readFileSync(0, "utf8");
const tokens = data.split(/\\s+/).filter(Boolean);
let pos = 0;
const next = () => tokens[pos++];

function main() {
  const n = Number(next());
  const values = [];
  for (let i = 0; i < n; i++) values.push(Number(next()));

  // TODO: solve
  console.log(values.length);
}

main();
`,
  python: `import sys


def main():
    data = sys.stdin.read().split()
    pos = 0
    n = int(data[pos]); pos += 1
    values = [int(x) for x in data[pos:pos + n]]

    # TODO: solve
    print(len(values))


main()
`,
  cpp: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    if (!(cin >> n)) return 0;
    vector<long long> values(n);
    for (auto &v : values) cin >> v;

    // TODO: solve
    cout << values.size() << "\\n";
    return 0;
}
`,
  java: `import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StreamTokenizer st = new StreamTokenizer(in);
        st.nextToken();
        int n = (int) st.nval;
        long[] values = new long[n];
        for (int i = 0; i < n; i++) { st.nextToken(); values[i] = (long) st.nval; }

        // TODO: solve
        StringBuilder out = new StringBuilder();
        out.append(values.length).append('\\n');
        System.out.print(out);
    }
}
`,
};

/** Scratchpad starters: no assumed input format. */
export const SCRATCH_STARTERS: Record<ArenaLanguage, string> = {
  javascript: `const input = require("fs").readFileSync(0, "utf8");
const lines = input.split("\\n");

console.log(lines[0]);
`,
  python: `import sys

lines = sys.stdin.read().split("\\n")
print(lines[0])
`,
  cpp: STARTERS.cpp,
  java: STARTERS.java,
};
