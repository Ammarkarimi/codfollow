import { join, lines, pickN, reader, type ProblemDef, type Rng } from "../lib";

function treeEdges(r: Rng, n: number, deep = false): [number, number][] {
  const perm = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const edges: [number, number][] = [];
  for (let k = 1; k < n; k++) {
    const p = perm[deep ? r.int(Math.max(0, k - 2), k - 1) : r.int(0, k - 1)];
    edges.push(r.bool() ? [p, perm[k]] : [perm[k], p]);
  }
  return r.shuffle(edges);
}

function editDistance(a: string, b: string): number {
  const m = b.length;
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= m; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[m];
}

export const MEDIUM_B: ProblemDef[] = [
  {
    slug: "typo-distance",
    title: "Typo Distance",
    difficulty: "Medium",
    tags: ["Dynamic Programming", "Strings"],
    statement: `A spell-checker ranks suggestions by how many single-character edits separate them from what you typed. One edit inserts a character, deletes a character, or replaces one character with another.

Given two words, print the minimum number of edits that turns the first word into the second.`,
    input: "Two lines, each holding one word of lowercase letters.",
    output: "Print the minimum number of edits.",
    constraints: ["1 ≤ length of each word ≤ 800"],
    samples: [
      { input: "flour\nflower\n", explanation: "Replace u with w and insert e: flour → flowr → flower. One edit is not enough." },
      { input: "lemon\nmelon\n", explanation: "Swap the roles of l and m with two replacements." },
    ],
    edge: ["a\na\n", "a\nb\n", "abc\nxyzabc\n", `${"a".repeat(800)}\n${"b".repeat(800)}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [20, 120], [600, 800]);
      const alpha = size === "small" ? "abc" : "abcdefghij";
      const a = r.word(n, alpha);
      let b: string;
      if (r.bool(0.6)) {
        // b is a mutated copy of a, so the answer is small-ish and interesting
        const arr = [...a];
        const edits = r.int(0, Math.max(1, Math.floor(n / 5)));
        for (let k = 0; k < edits; k++) {
          const op = r.int(0, 2);
          const i = r.int(0, arr.length);
          if (op === 0) arr.splice(i, 0, r.word(1, alpha));
          else if (op === 1 && arr.length > 1) arr.splice(Math.min(i, arr.length - 1), 1);
          else arr[Math.min(i, arr.length - 1)] = r.word(1, alpha);
        }
        b = arr.join("") || "a";
      } else b = r.word(pickN(r, size, [1, 8], [20, 120], [600, 800]), alpha);
      return `${a}\n${b}\n`;
    },
    solve: (inp) => {
      const [a, b] = lines(inp).map((l) => l.trim());
      return String(editDistance(a, b));
    },
  },
  {
    slug: "rising-ranks",
    title: "Rising Ranks",
    difficulty: "Medium",
    tags: ["Dynamic Programming", "Binary Search"],
    statement: `A player's rating was recorded after each of n matches. You want to show off a highlight reel: pick some of the matches, keeping their original order, so that the ratings at the picked matches strictly increase.

What is the largest number of matches the reel can contain? An O(n²) DP works for small logs. Keeping, for every reel length, the smallest possible last rating gives O(n log n).`,
    input: "The first line holds n. The second line holds the n ratings in match order.",
    output: "Print the maximum reel length.",
    constraints: ["1 ≤ n ≤ 2000", "0 ≤ rating ≤ 10^9"],
    samples: [
      { input: "8\n5 2 8 6 3 6 9 7\n", explanation: "2, 3, 6, 9 (matches 2, 5, 6, 7) is one reel of length 4. No reel of length 5 exists." },
      { input: "4\n5 5 5 5\n", explanation: "Ratings must strictly increase, so only one match can be picked." },
    ],
    edge: ["1\n0\n", "5\n1 2 3 4 5\n", "5\n5 4 3 2 1\n", "6\n1 1 2 2 3 3\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 9], [30, 300], [1500, 2000]);
      const hi = size === "small" ? 8 : r.pick([50, size === "medium" ? 1_000_000_000 : 1_000_000]);
      return `${n}\n${join(r.ints(n, 0, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const tails: number[] = [];
      for (let i = 0; i < n; i++) {
        const x = rd.num();
        let lo = 0;
        let hi = tails.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (tails[mid] < x) lo = mid + 1;
          else hi = mid;
        }
        tails[lo] = x;
      }
      return String(tails.length);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 2000) return "skip";
      const a = rd.nums(n);
      const dp = new Array(n).fill(1);
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (a[j] < a[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
      return String(Math.max(...dp));
    },
  },
  {
    slug: "spice-jar-combinations",
    title: "Spice Jar Combinations",
    difficulty: "Medium",
    tags: ["Backtracking"],
    statement: `A baker owns n spice jars, and no two jars weigh the same. For a recipe she needs a selection of jars (at least one jar, each jar used at most once) whose weights add up to exactly T grams.

List every such selection. Write each selection with its weights in increasing order, and list the selections in lexicographic order: compare the first weights, then the second, and so on, and a selection that is a prefix of another comes first.

Sort the weights, try including or skipping each jar in turn, and stop exploring as soon as the running total passes T.`,
    input: "The first line holds n and T. The second line holds the n jar weights.",
    output: "Print the number of selections on the first line, then one selection per line.",
    constraints: ["1 ≤ n ≤ 18", "1 ≤ weight ≤ 200", "1 ≤ T ≤ 500", "The tests keep the number of selections below 2000"],
    samples: [
      { input: "5 10\n2 3 5 7 8\n", explanation: "2 + 3 + 5, 2 + 8 and 3 + 7 all make 10. In lexicographic order [2, 3, 5] comes before [2, 8] because 3 < 8." },
      { input: "3 100\n1 2 3\n", explanation: "Even all jars together are far too light." },
    ],
    edge: ["1 5\n5\n", "1 5\n4\n", "4 10\n1 2 3 4\n", "3 6\n6 1 5\n"],
    gen: (r, size) => {
      for (;;) {
        const n = pickN(r, size, [1, 6], [8, 12], [15, 18]);
        const hi = size === "small" ? 15 : 200;
        const w = r.distinct(n, 1, hi);
        const T = r.int(1, Math.min(500, Math.max(1, Math.floor(w.reduce((a, b) => a + b, 0) * r.pick([0.2, 0.4, 0.6])))));
        const input = `${n} ${T}\n${join(w)}\n`;
        const count = Number(SPICE.solve(input).split("\n")[0]);
        if (count < 2000) return input;
      }
    },
    solve: (inp) => SPICE.solve(inp),
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const T = rd.num();
      const w = rd.nums(n).sort((a, b) => a - b);
      const res: number[][] = [];
      for (let mask = 1; mask < 1 << n; mask++) {
        const pick = w.filter((_, i) => mask & (1 << i));
        if (pick.reduce((a, b) => a + b, 0) === T) res.push(pick);
      }
      res.sort((a, b) => {
        for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
        return a.length - b.length;
      });
      return [String(res.length), ...res.map((x) => join(x))].join("\n");
    },
  },
  {
    slug: "autocomplete-counter",
    title: "Autocomplete Counter",
    difficulty: "Medium",
    tags: ["Trie", "Strings"],
    statement: `A search box keeps a dictionary of words and processes q operations in order:

- \`add w\` inserts the word w. A word can be added several times, and every copy counts.
- \`count p\` asks how many words currently in the dictionary start with the prefix p. A word counts as its own prefix.

Answer every count operation. A trie that stores a pass-through counter on every node answers each query in O(|p|).`,
    input: "The first line holds q. Each of the next q lines holds one operation.",
    output: "Print one line for each count operation.",
    constraints: ["1 ≤ q ≤ 1500", "Words and prefixes are 1 to 20 lowercase letters"],
    samples: [
      { input: "7\nadd apple\nadd app\nadd apply\ncount app\ncount appl\nadd app\ncount ap\n", explanation: "\"app\" prefixes all three words. \"appl\" prefixes apple and apply. After app is added a second time, four words start with \"ap\"." },
      { input: "2\ncount z\nadd z\n", explanation: "The dictionary is empty when the only query runs, so the answer is 0." },
    ],
    edge: ["1\nadd a\n", "3\nadd abc\ncount abcd\ncount abc\n", "4\nadd b\nadd b\nadd b\ncount b\n"],
    gen: (r, size) => {
      const q = pickN(r, size, [1, 8], [30, 300], [1000, 1500]);
      const alpha = size === "small" ? "ab" : "abcde";
      const maxLen = size === "small" ? 4 : 12;
      const ops = Array.from({ length: q }, () => `${r.bool(0.55) ? "add" : "count"} ${r.word(r.int(1, maxLen), alpha)}`);
      return `${q}\n${ops.join("\n")}\n`;
    },
    solve: (inp) => {
      const ls = lines(inp);
      const q = Number(ls[0]);
      const next: Map<string, number>[] = [new Map()];
      const pass = [0];
      const out: number[] = [];
      for (let k = 1; k <= q; k++) {
        const [op, w] = ls[k].trim().split(/\s+/);
        let node = 0;
        if (op === "add") {
          for (const c of w) {
            let nx = next[node].get(c);
            if (nx === undefined) {
              nx = next.length;
              next.push(new Map());
              pass.push(0);
              next[node].set(c, nx);
            }
            node = nx;
            pass[node]++;
          }
        } else {
          let ok = true;
          for (const c of w) {
            const nx = next[node].get(c);
            if (nx === undefined) {
              ok = false;
              break;
            }
            node = nx;
          }
          out.push(ok ? pass[node] : 0);
        }
      }
      return out.join("\n");
    },
    brute: (inp) => {
      const ls = lines(inp);
      const q = Number(ls[0]);
      if (q > 400) return "skip";
      const words: string[] = [];
      const out: number[] = [];
      for (let k = 1; k <= q; k++) {
        const [op, w] = ls[k].trim().split(/\s+/);
        if (op === "add") words.push(w);
        else out.push(words.filter((x) => x.startsWith(w)).length);
      }
      return out.join("\n");
    },
  },
  {
    slug: "brightest-pair",
    title: "Brightest Pair",
    difficulty: "Medium",
    tags: ["Trie", "Bit Manipulation"],
    statement: `Each of n lamps has a code, a non-negative integer. When two different lamps are wired together, their combined brightness is the bitwise XOR of their two codes.

Find the brightest possible pair. Checking all pairs is quadratic. A binary trie over the bits of the codes, walked greedily from the highest bit, finds each lamp's best partner in about 30 steps.`,
    input: "The first line holds n. The second line holds the n codes.",
    output: "Print the maximum XOR of two different lamps' codes.",
    constraints: ["2 ≤ n ≤ 1500", "0 ≤ code < 2^30"],
    samples: [
      { input: "4\n3 10 5 25\n", explanation: "5 XOR 25 = 00101 XOR 11001 = 11100 = 28, the largest of the six pairs." },
      { input: "2\n7 7\n", explanation: "Equal codes cancel out." },
    ],
    edge: ["2\n0 0\n", "2\n0 1073741823\n", "3\n1 2 4\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [2, 8], [30, 300], [1200, 1500]);
      const hi = size === "small" ? 31 : r.pick([1023, (1 << 30) - 1]);
      return `${n}\n${join(r.ints(n, 0, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const a = rd.nums(n);
      const zero: number[] = [0];
      const one: number[] = [0];
      const insert = (x: number) => {
        let node = 0;
        for (let b = 29; b >= 0; b--) {
          const kids = (x >> b) & 1 ? one : zero;
          if (!kids[node]) {
            kids[node] = zero.length;
            zero.push(0);
            one.push(0);
          }
          node = kids[node];
        }
      };
      let best = 0;
      insert(a[0]);
      for (let i = 1; i < n; i++) {
        let node = 0;
        let val = 0;
        for (let b = 29; b >= 0; b--) {
          const bit = (a[i] >> b) & 1;
          const want = bit ? zero : one;
          if (want[node]) {
            val |= 1 << b;
            node = want[node];
          } else node = (bit ? one : zero)[node];
        }
        best = Math.max(best, val);
        insert(a[i]);
      }
      return String(best);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 1500) return "skip";
      const a = rd.nums(n);
      let best = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) best = Math.max(best, a[i] ^ a[j]);
      return String(best);
    },
  },
  {
    slug: "hopscotch-reach",
    title: "Hopscotch Reach",
    difficulty: "Medium",
    tags: ["Greedy", "Arrays"],
    statement: `Squares 1 to n are drawn in a row. Square i holds a number a_i, the longest jump you may make from it: from square i you can land on any square i + 1, …, i + a_i. A 0 means you are stuck on that square.

Starting on square 1, what is the fewest number of jumps that reaches square n? Print -1 if square n cannot be reached. Think of it as a breadth-first search in which each layer is a contiguous range of squares.`,
    input: "The first line holds n. The second line holds a_1 … a_n.",
    output: "Print the minimum number of jumps, or -1.",
    constraints: ["1 ≤ n ≤ 3000", "0 ≤ a_i ≤ 3000"],
    samples: [
      { input: "6\n2 3 1 1 4 1\n", explanation: "Jump 1 → 2 → 5 → 6. From square 1 you can only reach squares 2 and 3, and neither reaches square 6 in one more jump." },
      { input: "4\n1 0 2 1\n", explanation: "Square 2 has jump length 0 and every route passes through it." },
    ],
    edge: ["1\n0\n", "2\n0 5\n", "2\n1 0\n", `3000\n${Array(3000).fill(1).join(" ")}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [30, 300], [2000, 3000]);
      const hi = r.pick([2, 4, 10, size === "large" ? 200 : 20]);
      const a = r.ints(n, 0, hi);
      if (r.bool(0.6)) for (let i = 0; i < n; i++) if (a[i] === 0 && r.bool(0.8)) a[i] = 1;
      return `${n}\n${join(a)}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const a = rd.nums(n);
      let jumps = 0;
      let end = 0;
      let far = 0;
      for (let i = 0; i < n - 1; i++) {
        if (i > far) return "-1";
        far = Math.max(far, i + a[i]);
        if (i === end) {
          if (far <= i) return "-1";
          jumps++;
          end = far;
          if (end >= n - 1) break;
        }
      }
      return end >= n - 1 ? String(jumps) : "-1";
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 3000) return "skip";
      const a = rd.nums(n);
      const d = new Array(n).fill(-1);
      d[0] = 0;
      const q = [0];
      for (let h = 0; h < q.length; h++) {
        const i = q[h];
        for (let j = i + 1; j <= Math.min(n - 1, i + a[i]); j++)
          if (d[j] < 0) {
            d[j] = d[i] + 1;
            q.push(j);
          }
      }
      return String(d[n - 1]);
    },
  },
  {
    slug: "overlapping-bookings",
    title: "Overlapping Bookings",
    difficulty: "Medium",
    tags: ["Sorting", "Arrays", "Greedy"],
    statement: `A meeting-room calendar holds n bookings, each a closed time interval [s, e]. Bookings that overlap, or that touch because one ends exactly when the other starts, form a single busy block.

Print the busy blocks in increasing order of start time.`,
    input: "The first line holds n. Each of the next n lines holds s and e of one booking, in no particular order.",
    output: "Print the number of blocks k, then k lines with the start and end of each block.",
    constraints: ["1 ≤ n ≤ 1000", "0 ≤ s ≤ e ≤ 10^9"],
    samples: [
      { input: "4\n1 3\n8 10\n2 6\n10 12\n", explanation: "[1, 3] and [2, 6] overlap into [1, 6]. [8, 10] and [10, 12] touch at 10 and become [8, 12]." },
      { input: "2\n5 5\n1 9\n", explanation: "The zero-length booking at 5 lies inside [1, 9]." },
    ],
    edge: ["1\n0 0\n", "2\n1 2\n3 4\n", "3\n1 10\n2 3\n4 5\n", "2\n0 1000000000\n0 1000000000\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 6], [20, 200], [700, 900]);
      const hi = size === "small" ? 20 : size === "medium" ? 1000 : 1_000_000_000;
      const span = Math.max(1, Math.floor(hi / Math.max(1, n / 3)));
      const rows = Array.from({ length: n }, () => {
        const s = r.int(0, hi);
        return `${s} ${Math.min(hi, s + r.int(0, span))}`;
      });
      return `${n}\n${rows.join("\n")}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const iv = Array.from({ length: n }, () => [rd.num(), rd.num()]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const out: number[][] = [];
      for (const [s, e] of iv) {
        const last = out[out.length - 1];
        if (last && s <= last[1]) last[1] = Math.max(last[1], e);
        else out.push([s, e]);
      }
      return [String(out.length), ...out.map((x) => join(x))].join("\n");
    },
  },
  {
    slug: "exact-rainfall-windows",
    title: "Exact Rainfall Windows",
    difficulty: "Medium",
    tags: ["Hashing", "Prefix Sum"],
    statement: `A reservoir gauge records the change in water level on each of n days. A change can be negative when more water leaves than arrives.

Count the contiguous periods of one or more days whose total change is exactly k. Because changes can be negative, a sliding window does not work. Prefix sums with a hash map of how often each sum has occurred do.`,
    input: "The first line holds n and k. The second line holds the n daily changes.",
    output: "Print the number of periods.",
    constraints: ["1 ≤ n ≤ 3000", "−1000 ≤ change ≤ 1000", "−10^6 ≤ k ≤ 10^6"],
    samples: [
      { input: "5 3\n1 2 -1 3 1\n", explanation: "Days 1–2 (1 + 2), day 4 (3) and days 3–5 (−1 + 3 + 1) each total 3." },
      { input: "3 0\n0 0 0\n", explanation: "All six periods (three single days, two pairs, one triple) total 0." },
    ],
    edge: ["1 5\n5\n", "1 5\n-5\n", `3000 0\n${Array(3000).fill(0).join(" ")}\n`, "4 0\n1 -1 1 -1\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [30, 300], [2000, 3000]);
      const hi = r.pick([1, 3, size === "small" ? 5 : 1000]);
      const a = r.ints(n, -hi, hi);
      let k = r.int(-3 * hi, 3 * hi);
      if (r.bool(0.5)) {
        const i = r.int(0, n - 1);
        const j = r.int(i, Math.min(n - 1, i + 10));
        k = a.slice(i, j + 1).reduce((x, y) => x + y, 0);
      }
      return `${n} ${k}\n${join(a)}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const k = rd.num();
      const seen = new Map<number, number>([[0, 1]]);
      let sum = 0;
      let count = 0;
      for (let i = 0; i < n; i++) {
        sum += rd.num();
        count += seen.get(sum - k) ?? 0;
        seen.set(sum, (seen.get(sum) ?? 0) + 1);
      }
      return String(count);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 1500) return "skip";
      const k = rd.num();
      const a = rd.nums(n);
      let c = 0;
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = i; j < n; j++) {
          s += a[j];
          if (s === k) c++;
        }
      }
      return String(c);
    },
  },
  {
    slug: "longest-trail-in-the-park",
    title: "Longest Trail in the Park",
    difficulty: "Medium",
    tags: ["Trees", "DFS / BFS"],
    statement: `A park has n clearings joined by n − 1 trails, so that there is exactly one way to walk between any two clearings without reusing a trail. Each trail has a length.

Find the longest walk between two clearings that never reuses a trail, and print its length. A classic trick: the clearing farthest from any starting point is one end of a longest walk.`,
    input: "The first line holds n. Each of the next n − 1 lines holds a trail u v w.",
    output: "Print the length of the longest walk.",
    constraints: ["1 ≤ n ≤ 1000", "1 ≤ w ≤ 10^4"],
    samples: [
      { input: "5\n1 2 3\n2 3 4\n2 4 2\n4 5 6\n", explanation: "Clearing 3 → 2 → 4 → 5 is 4 + 2 + 6 = 12 long. The walk from 1 to 5 is only 11." },
      { input: "1\n", explanation: "A single clearing has no trails, so the longest walk is 0." },
    ],
    edge: ["2\n1 2 10000\n", "3\n1 2 1\n1 3 1\n", `4\n1 2 5\n1 3 5\n1 4 5\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [20, 300], [800, 1000]);
      const edges = treeEdges(r, n, r.bool(0.3));
      const hi = size === "small" ? 9 : 10000;
      return `${n}\n${edges.map(([u, v]) => `${u} ${v} ${r.int(1, hi)}`).join("\n")}${edges.length ? "\n" : ""}`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const adj: [number, number][][] = Array.from({ length: n + 1 }, () => []);
      for (let k = 0; k < n - 1; k++) {
        const u = rd.num();
        const v = rd.num();
        const w = rd.num();
        adj[u].push([v, w]);
        adj[v].push([u, w]);
      }
      const far = (s: number): [number, number] => {
        const d = new Array(n + 1).fill(-1);
        d[s] = 0;
        const st = [s];
        let best = s;
        while (st.length) {
          const u = st.pop()!;
          if (d[u] > d[best]) best = u;
          for (const [v, w] of adj[u])
            if (d[v] < 0) {
              d[v] = d[u] + w;
              st.push(v);
            }
        }
        return [best, d[best]];
      };
      const [a] = far(1);
      return String(far(a)[1]);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 200) return "skip";
      const adj: [number, number][][] = Array.from({ length: n + 1 }, () => []);
      for (let k = 0; k < n - 1; k++) {
        const u = rd.num();
        const v = rd.num();
        const w = rd.num();
        adj[u].push([v, w]);
        adj[v].push([u, w]);
      }
      let best = 0;
      for (let s = 1; s <= n; s++) {
        const d = new Array(n + 1).fill(-1);
        d[s] = 0;
        const st = [s];
        while (st.length) {
          const u = st.pop()!;
          best = Math.max(best, d[u]);
          for (const [v, w] of adj[u])
            if (d[v] < 0) {
              d[v] = d[u] + w;
              st.push(v);
            }
        }
      }
      return String(best);
    },
  },
  {
    slug: "is-it-a-search-tree",
    title: "Is It a Search Tree?",
    difficulty: "Medium",
    tags: ["Trees"],
    statement: `A binary tree has n nodes numbered 1 to n, and node 1 is the root. Each node stores a key and the indices of its left and right children (0 means no child).

Decide whether the tree is a binary search tree: for every node, all keys in its left subtree must be strictly smaller than its key, and all keys in its right subtree strictly larger. Checking each node only against its direct children is not enough. Pass down the allowed range instead.`,
    input: "The first line holds n. Line i + 1 holds key_i, left_i and right_i for node i.",
    output: "Print YES or NO.",
    constraints: ["1 ≤ n ≤ 1000", "−10^9 ≤ key ≤ 10^9", "The child links form a valid binary tree rooted at node 1"],
    samples: [
      { input: "5\n8 2 3\n3 4 5\n10 0 0\n1 0 0\n9 0 0\n", explanation: "Node 5 (key 9) is a fine right child of node 2 (key 3), but it lies in the root's left subtree while 9 > 8." },
      { input: "3\n5 2 3\n2 0 0\n7 0 0\n", explanation: "2 < 5 < 7, so this small tree is a search tree." },
    ],
    edge: ["1\n0 0 0\n", "2\n5 2 0\n5 0 0\n", "2\n5 0 2\n6 0 0\n", "3\n-1000000000 0 2\n1000000000 3 0\n0 0 0\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 7], [20, 200], [600, 800]);
      const hi = size === "small" ? 20 : 1_000_000_000;
      const keys = r.distinct(n, -hi, hi);
      // Build a real BST by inserting the keys in random order, then maybe corrupt it.
      const key = [0];
      const L = [0];
      const R = [0];
      const order = r.shuffle(Array.from({ length: n }, (_, i) => i));
      for (let k = 0; k < n; k++) {
        key.push(keys[order[k]]);
        L.push(0);
        R.push(0);
        const id = k + 1;
        if (id === 1) continue;
        let cur = 1;
        for (;;) {
          if (key[id] < key[cur]) {
            if (!L[cur]) {
              L[cur] = id;
              break;
            }
            cur = L[cur];
          } else {
            if (!R[cur]) {
              R[cur] = id;
              break;
            }
            cur = R[cur];
          }
        }
      }
      if (n > 1 && r.bool(0.55)) {
        const a = r.int(1, n);
        if (r.bool()) {
          const b = r.int(1, n);
          [key[a], key[b]] = [key[b], key[a]];
        } else key[a] += r.pick([-1, 1]) * r.int(1, size === "small" ? 5 : 1000);
      }
      // Relabel nodes 2..n so the numbering does not give the structure away.
      const perm = [0, 1, ...r.shuffle(Array.from({ length: n - 1 }, (_, i) => i + 2))];
      const inv = new Array(n + 1);
      perm.forEach((p, i) => (inv[p] = i));
      const rows: string[] = [];
      for (let newId = 1; newId <= n; newId++) {
        const old = inv[newId];
        rows.push(`${key[old]} ${L[old] ? perm[L[old]] : 0} ${R[old] ? perm[R[old]] : 0}`);
      }
      return `${n}\n${rows.join("\n")}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const key = [0];
      const L = [0];
      const R = [0];
      for (let i = 1; i <= n; i++) {
        key.push(rd.num());
        L.push(rd.num());
        R.push(rd.num());
      }
      const st: [number, number, number][] = [[1, -Infinity, Infinity]];
      while (st.length) {
        const [u, lo, hi] = st.pop()!;
        if (!(key[u] > lo && key[u] < hi)) return "NO";
        if (L[u]) st.push([L[u], lo, key[u]]);
        if (R[u]) st.push([R[u], key[u], hi]);
      }
      return "YES";
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const key = [0];
      const L = [0];
      const R = [0];
      for (let i = 1; i <= n; i++) {
        key.push(rd.num());
        L.push(rd.num());
        R.push(rd.num());
      }
      const inorder: number[] = [];
      const walk = (u: number) => {
        if (!u) return;
        walk(L[u]);
        inorder.push(key[u]);
        walk(R[u]);
      };
      if (n > 2000) return "skip";
      walk(1);
      for (let i = 1; i < inorder.length; i++) if (inorder[i] <= inorder[i - 1]) return "NO";
      return "YES";
    },
  },
  {
    slug: "modular-power",
    title: "Modular Power",
    difficulty: "Medium",
    tags: ["Math", "Bit Manipulation"],
    statement: `Compute a^b mod m for several queries. The exponent b can be as large as 10^18, so multiplying a by itself b times is out of the question. Square-and-multiply instead, walking over the bits of b.

By convention 0^0 = 1. The result must lie between 0 and m − 1.

Note for JavaScript: a product of two numbers below 10^9 can exceed 2^53, so use BigInt for the multiplications.`,
    input: "The first line holds t. Each of the next t lines holds a, b and m.",
    output: "Print t lines with a^b mod m.",
    constraints: ["1 ≤ t ≤ 1000", "0 ≤ a ≤ 10^9", "0 ≤ b ≤ 10^18", "1 ≤ m ≤ 10^9"],
    samples: [
      { input: "3\n2 10 1000\n3 0 7\n7 222 10\n", explanation: "2^10 = 1024 → 24. Anything to the power 0 is 1. Powers of 7 end in 7, 9, 3, 1 in a cycle of 4, and 222 leaves remainder 2, so the last digit is 9." },
      { input: "1\n5 3 1\n", explanation: "Every number is 0 modulo 1." },
    ],
    edge: ["1\n0 0 1\n", "1\n0 0 7\n", "1\n0 5 7\n", "1\n1000000000 1000000000000000000 999999937\n", "1\n999999999 999999999999999999 1000000000\n"],
    gen: (r, size) => {
      const t = pickN(r, size, [1, 5], [20, 100], [250, 300]);
      const rows = Array.from({ length: t }, () => {
        const a = r.int(0, size === "small" ? 10 : 1_000_000_000);
        const b = size === "small" ? String(r.int(0, 20)) : `${r.int(0, 999_999_999)}${String(r.int(0, 999_999_999)).padStart(9, "0")}`.replace(/^0+(?=\d)/, "");
        const m = r.int(1, size === "small" ? 50 : 1_000_000_000);
        return `${a} ${b} ${m}`;
      });
      return `${t}\n${rows.join("\n")}\n`;
    },
    solve: (inp) => {
      const t = inp.split(/\s+/).filter(Boolean);
      const q = Number(t[0]);
      const out: string[] = [];
      for (let k = 0; k < q; k++) {
        let a = BigInt(t[1 + 3 * k]);
        let b = BigInt(t[2 + 3 * k]);
        const m = BigInt(t[3 + 3 * k]);
        let res = 1n % m;
        a %= m;
        while (b > 0n) {
          if (b & 1n) res = (res * a) % m;
          a = (a * a) % m;
          b >>= 1n;
        }
        out.push(res.toString());
      }
      return out.join("\n");
    },
    brute: (inp) => {
      const t = inp.split(/\s+/).filter(Boolean);
      const q = Number(t[0]);
      const out: string[] = [];
      for (let k = 0; k < q; k++) {
        const a = BigInt(t[1 + 3 * k]);
        const b = Number(t[2 + 3 * k]);
        const m = BigInt(t[3 + 3 * k]);
        if (b > 100) return "skip";
        let res = 1n % m;
        for (let i = 0; i < b; i++) res = (res * a) % m;
        out.push(res.toString());
      }
      return out.join("\n");
    },
  },
  {
    slug: "cheapest-cable-network",
    title: "Cheapest Cable Network",
    difficulty: "Medium",
    tags: ["Graphs", "Greedy", "Union Find"],
    statement: `A company has n offices and a list of m cables it could install. The cable \`u v c\` would connect offices u and v at a cost of c. Choose cables so that every office can reach every other office, directly or through other offices, at the lowest total cost.

Print the minimum total cost, or -1 if no choice of cables connects all offices. Taking cables from cheapest to most expensive and skipping any that would close a loop (tracked with a disjoint-set union) gives the optimum.`,
    input: "The first line holds n and m. Each of the next m lines holds a cable u v c.",
    output: "Print the minimum total cost, or -1.",
    constraints: ["1 ≤ n ≤ 1000", "0 ≤ m ≤ 2000", "1 ≤ c ≤ 10^6", "u ≠ v; several cables may join the same pair"],
    samples: [
      { input: "4 5\n1 2 3\n2 3 1\n3 4 4\n1 4 2\n1 3 5\n", explanation: "Take 2–3 (1), 1–4 (2) and 1–2 (3) for a total of 6. Every other cable would close a loop or cost more." },
      { input: "3 1\n1 2 5\n", explanation: "No cable reaches office 3." },
    ],
    edge: ["1 0\n", "2 0\n", "2 2\n1 2 7\n2 1 3\n", "3 3\n1 2 1000000\n2 3 1000000\n1 3 1000000\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 6], [20, 200], [400, 600]);
      const rows: string[] = [];
      if (n > 1 && r.bool(0.75)) for (const [u, v] of treeEdges(r, n)) rows.push(`${u} ${v} ${r.int(1, 1_000_000)}`);
      const extra = n > 1 ? pickN(r, size, [0, 6], [n, 3 * n], [n / 2, n]) : 0;
      for (let k = 0; k < extra; k++) {
        const u = r.int(1, n);
        let v = r.int(1, n);
        while (v === u) v = r.int(1, n);
        rows.push(`${u} ${v} ${r.int(1, size === "small" ? 9 : 1_000_000)}`);
      }
      r.shuffle(rows);
      return `${n} ${rows.length}\n${rows.join("\n")}${rows.length ? "\n" : ""}`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const m = rd.num();
      const e = Array.from({ length: m }, () => [rd.num(), rd.num(), rd.num()]).sort((a, b) => a[2] - b[2]);
      const p = Array.from({ length: n + 1 }, (_, i) => i);
      const find = (x: number): number => {
        while (p[x] !== x) x = p[x] = p[p[x]];
        return x;
      };
      let cost = 0;
      let used = 0;
      for (const [u, v, c] of e) {
        const a = find(u);
        const b = find(v);
        if (a === b) continue;
        p[a] = b;
        cost += c;
        used++;
      }
      return used === n - 1 ? String(cost) : "-1";
    },
    brute: (inp) => {
      // Prim's algorithm, O(n^2)
      const rd = reader(inp);
      const n = rd.num();
      if (n > 300) return "skip";
      const m = rd.num();
      const w = Array.from({ length: n + 1 }, () => new Array(n + 1).fill(Infinity));
      for (let k = 0; k < m; k++) {
        const u = rd.num();
        const v = rd.num();
        const c = rd.num();
        w[u][v] = w[v][u] = Math.min(w[u][v], c);
      }
      const inT = new Array(n + 1).fill(false);
      const d = new Array(n + 1).fill(Infinity);
      d[1] = 0;
      let total = 0;
      for (let it = 0; it < n; it++) {
        let u = -1;
        for (let i = 1; i <= n; i++) if (!inT[i] && (u < 0 || d[i] < d[u])) u = i;
        if (d[u] === Infinity) return "-1";
        inT[u] = true;
        total += d[u];
        for (let v = 1; v <= n; v++) if (!inT[v] && w[u][v] < d[v]) d[v] = w[u][v];
      }
      return String(total);
    },
  },
  {
    slug: "peak-in-every-window",
    title: "Peak in Every Window",
    difficulty: "Medium",
    tags: ["Sliding Window", "Queue"],
    statement: `A sensor produced n readings. For a window size k, report the highest reading in every window of k consecutive readings, from the leftmost window to the rightmost.

A double-ended queue of candidate positions, kept in decreasing order of reading, gives each window's maximum in amortised O(1).`,
    input: "The first line holds n and k. The second line holds the n readings.",
    output: "Print n − k + 1 integers on one line.",
    constraints: ["1 ≤ k ≤ n ≤ 1500", "−10^9 ≤ reading ≤ 10^9"],
    samples: [
      { input: "7 3\n4 2 12 3 8 1 5\n", explanation: "The windows are [4 2 12], [2 12 3], [12 3 8], [3 8 1] and [8 1 5]." },
      { input: "3 1\n-1 -5 2\n", explanation: "With k = 1 every reading is its own window." },
    ],
    edge: ["1 1\n7\n", "4 4\n1 2 3 4\n", "5 2\n5 4 3 2 1\n", "5 3\n2 2 2 2 2\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 9], [30, 300], [1000, 1500]);
      const k = r.int(1, r.bool(0.5) ? Math.min(n, 10) : n);
      const hi = size === "small" ? 9 : size === "medium" ? 1_000_000_000 : 1_000_000;
      return `${n} ${k}\n${join(r.ints(n, -hi, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const k = rd.num();
      const a = rd.nums(n);
      const dq = new Int32Array(n);
      let h = 0;
      let t = 0;
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        while (t > h && a[dq[t - 1]] <= a[i]) t--;
        dq[t++] = i;
        if (dq[h] <= i - k) h++;
        if (i >= k - 1) out.push(a[dq[h]]);
      }
      return join(out);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const k = rd.num();
      if (n * k > 2_000_000) return "skip";
      const a = rd.nums(n);
      const out: number[] = [];
      for (let i = 0; i + k <= n; i++) out.push(Math.max(...a.slice(i, i + k)));
      return join(out);
    },
  },
];

/** Shared by the generator (to cap output size) and the reference. */
const SPICE = {
  solve(inp: string): string {
    const rd = reader(inp);
    const n = rd.num();
    const T = rd.num();
    const w = rd.nums(n).sort((a, b) => a - b);
    const res: string[] = [];
    const cur: number[] = [];
    const go = (i: number, left: number) => {
      if (left === 0) {
        res.push(join(cur));
        // keep extending is pointless: all weights are positive
        return;
      }
      for (let j = i; j < n && w[j] <= left; j++) {
        cur.push(w[j]);
        go(j + 1, left - w[j]);
        cur.pop();
      }
    };
    go(0, T);
    return [String(res.length), ...res].join("\n");
  },
};
