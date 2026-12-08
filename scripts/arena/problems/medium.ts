import { join, lines, MinHeap, pickN, reader, type ProblemDef, type Rng } from "../lib";

/** Random grid of '#'/'.' with the given land density. */
function grid(r: Rng, rows: number, cols: number, density: number): string[] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => (r.bool(density) ? "#" : ".")).join(""));
}

/** Random tree on nodes 1..n as an edge list [u, v]. */
function treeEdges(r: Rng, n: number, deep = false): [number, number][] {
  const perm = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const edges: [number, number][] = [];
  for (let k = 1; k < n; k++) {
    const p = perm[deep ? r.int(Math.max(0, k - 2), k - 1) : r.int(0, k - 1)];
    edges.push(r.bool() ? [p, perm[k]] : [perm[k], p]);
  }
  return r.shuffle(edges);
}

export const MEDIUM_A: ProblemDef[] = [
  {
    slug: "longest-fresh-streak",
    title: "Longest Fresh Streak",
    difficulty: "Medium",
    tags: ["Sliding Window", "Hashing", "Strings"],
    statement: `A radio station logs the genre of every song it plays as a single character, so a day's playlist becomes one string. The programme director loves stretches where no genre repeats.

Find the length of the longest contiguous stretch of the log in which all characters are different.`,
    input: "A single line with the log s (lowercase letters and digits).",
    output: "Print the length of the longest stretch without a repeated character.",
    constraints: ["1 ≤ |s| ≤ 5·10^4"],
    samples: [
      { input: "pqrpqsr\n", explanation: "\"rpqs\" (positions 3–6) and \"pqsr\" (positions 4–7) have four different characters each. Every stretch of five has a repeat." },
      { input: "zzzz\n", explanation: "Any two neighbouring characters repeat, so the best stretch is a single character." },
    ],
    edge: ["a\n", "abcdefghijklmnopqrstuvwxyz0123456789\n", "abba\n", "dvdf\n", `${"ab".repeat(20000)}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 12], [40, 400], [30000, 50000]);
      const alpha = size === "small" ? "abcde" : r.pick(["abcdefghij", "abcdefghijklmnopqrstuvwxyz0123456789"]);
      return `${r.word(n, alpha)}\n`;
    },
    solve: (inp) => {
      const s = inp.trim();
      const last = new Map<string, number>();
      let best = 0;
      let lo = 0;
      for (let i = 0; i < s.length; i++) {
        const p = last.get(s[i]);
        if (p !== undefined && p >= lo) lo = p + 1;
        last.set(s[i], i);
        best = Math.max(best, i - lo + 1);
      }
      return String(best);
    },
    brute: (inp) => {
      const s = inp.trim();
      if (s.length > 500) return "skip";
      let best = 0;
      for (let i = 0; i < s.length; i++)
        for (let j = i; j < s.length; j++) {
          const sub = s.slice(i, j + 1);
          if (new Set(sub).size === sub.length) best = Math.max(best, sub.length);
        }
      return String(best);
    },
  },
  {
    slug: "balanced-trios",
    title: "Balanced Trios",
    difficulty: "Medium",
    tags: ["Two Pointers", "Sorting", "Arrays"],
    timeLimitMs: 2000,
    statement: `You are given n integers. A balanced trio is a choice of three different positions whose values add up to 0.

Count the different value combinations that balanced trios can have. Two trios with the same three values (in any order) count once, however many ways they can be picked. Sorting first lets you avoid duplicates and use two pointers.`,
    input: "The first line holds n. The second line holds the n integers.",
    output: "Print the number of distinct value combinations {a, b, c} with a + b + c = 0.",
    constraints: ["3 ≤ n ≤ 1500", "−10^5 ≤ a_i ≤ 10^5"],
    samples: [
      { input: "6\n-2 0 1 1 2 -1\n", explanation: "The combinations are {−2, 0, 2}, {−2, 1, 1} and {−1, 0, 1}." },
      { input: "4\n0 0 0 0\n", explanation: "Many triples of positions work, but they all use the values {0, 0, 0}, so the answer is 1." },
    ],
    edge: ["3\n1 2 3\n", "3\n-1 0 1\n", "5\n0 0 0 1 -1\n", "6\n2 2 -4 -4 2 8\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [3, 8], [30, 200], [1200, 1500]);
      const hi = size === "small" ? 5 : size === "medium" ? 50 : 100000;
      return `${n}\n${join(r.ints(n, -hi, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const a = rd.nums(n).sort((x, y) => x - y);
      let count = 0;
      for (let i = 0; i < n - 2; i++) {
        if (i > 0 && a[i] === a[i - 1]) continue;
        let l = i + 1;
        let h = n - 1;
        while (l < h) {
          const s = a[i] + a[l] + a[h];
          if (s < 0) l++;
          else if (s > 0) h--;
          else {
            count++;
            const lv = a[l];
            while (l < h && a[l] === lv) l++;
            h--;
          }
        }
      }
      return String(count);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 120) return "skip";
      const a = rd.nums(n);
      const seen = new Set<string>();
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
          for (let k = j + 1; k < n; k++)
            if (a[i] + a[j] + a[k] === 0) seen.add([a[i], a[j], a[k]].sort((x, y) => x - y).join(","));
      return String(seen.size);
    },
  },
  {
    slug: "days-until-warmer",
    title: "Days Until Warmer",
    difficulty: "Medium",
    tags: ["Stack", "Arrays"],
    statement: `A forecast lists the temperature for each of the next n days. For every day, work out how many days you would have to wait for a strictly warmer day. If no warmer day comes later in the forecast, write 0 for that day.

Checking every later day for every day is quadratic. A stack of days that are still waiting gives a linear solution.`,
    input: "The first line holds n. The second line holds the n temperatures.",
    output: "Print n integers on one line: the wait for each day.",
    constraints: ["1 ≤ n ≤ 2·10^4", "−100 ≤ temperature ≤ 100"],
    samples: [
      { input: "7\n12 10 11 15 9 9 14\n", explanation: "Day 1 (12°) waits 3 days for 15°. Day 4 (15°) never sees anything warmer. Both 9° days wait for the 14° on day 7." },
      { input: "3\n5 5 5\n", explanation: "Equal temperatures are not warmer, so nobody gets a warmer day." },
    ],
    edge: ["1\n0\n", "5\n1 2 3 4 5\n", "5\n5 4 3 2 1\n", `20000\n${Array.from({ length: 20000 }, (_, i) => 100 - (i % 200)).join(" ")}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 10], [30, 300], [15000, 20000]);
      const hi = size === "small" ? 5 : 100;
      return `${n}\n${join(r.ints(n, -hi, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const t = rd.nums(n);
      const ans = new Array(n).fill(0);
      const st: number[] = [];
      for (let i = 0; i < n; i++) {
        while (st.length && t[st[st.length - 1]] < t[i]) {
          const j = st.pop()!;
          ans[j] = i - j;
        }
        st.push(i);
      }
      return join(ans);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 3000) return "skip";
      const t = rd.nums(n);
      return join(
        t.map((v, i) => {
          for (let j = i + 1; j < n; j++) if (t[j] > v) return j - i;
          return 0;
        }),
      );
    },
  },
  {
    slug: "smallest-truck",
    title: "Smallest Truck",
    difficulty: "Medium",
    tags: ["Binary Search", "Greedy"],
    statement: `A warehouse must ship n crates, strictly in the order they are lined up, within d days. Each day one truck is loaded with the next crates in the line, one after another, for as long as the next crate still fits under the truck's capacity. Then the truck leaves. Crates cannot be split, skipped or reordered.

What is the smallest truck capacity that ships every crate within d days?

Checking one capacity is a simple greedy pass, and if a capacity works then every larger one does too.`,
    input: "The first line holds n and d. The second line holds the n crate weights in line order.",
    output: "Print the minimum capacity.",
    constraints: ["1 ≤ d ≤ n ≤ 2·10^4", "1 ≤ weight ≤ 10^4"],
    samples: [
      { input: "6 3\n4 8 2 5 6 3\n", explanation: "With capacity 12 the trips are [4, 8], [2, 5], [6, 3]. With 11 the trips would be [4], [8, 2], [5, 6], [3], one day too many." },
      { input: "3 3\n7 2 9\n", explanation: "One crate per day works, and the truck must at least carry the 9." },
    ],
    edge: ["1 1\n10000\n", "3 1\n1 2 3\n", "5 5\n5 4 3 2 1\n", "4 2\n10 1 1 10\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [30, 300], [15000, 20000]);
      const d = r.int(1, n);
      return `${n} ${d}\n${join(r.ints(n, 1, size === "small" ? 10 : 10000))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const d = rd.num();
      const w = rd.nums(n);
      const days = (cap: number) => {
        let used = 1;
        let load = 0;
        for (const x of w) {
          if (load + x > cap) {
            used++;
            load = 0;
          }
          load += x;
        }
        return used;
      };
      let lo = Math.max(...w);
      let hi = w.reduce((a, b) => a + b, 0);
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (days(mid) <= d) hi = mid;
        else lo = mid + 1;
      }
      return String(lo);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const d = rd.num();
      const w = rd.nums(n);
      const total = w.reduce((a, b) => a + b, 0);
      if (total > 3000) return "skip";
      for (let cap = Math.max(...w); ; cap++) {
        let used = 1;
        let load = 0;
        for (const x of w) {
          if (load + x > cap) {
            used++;
            load = 0;
          }
          load += x;
        }
        if (used <= d) return String(cap);
      }
    },
  },
  {
    slug: "find-on-the-turntable",
    title: "Find It on the Turntable",
    difficulty: "Medium",
    tags: ["Binary Search"],
    statement: `A list of n distinct integers was sorted in increasing order and then turned like a turntable: some number of elements were taken from the front and moved, in order, to the back. The turn may also be zero.

For each query value, print its 0-based position in the turned list, or -1 if it is not there. Aim for O(log n) per query: at every step of a binary search, at least one half of the range is still sorted.`,
    input: "The first line holds n and q. The second line holds the turned list. The third line holds the q query values.",
    output: "Print q lines, one position per query.",
    constraints: ["1 ≤ n, q ≤ 10^4", "−10^9 ≤ values ≤ 10^9", "All list values are distinct"],
    samples: [
      { input: "6 3\n15 18 22 3 7 11\n7 22 10\n", explanation: "7 is at position 4 and 22 at position 2. 10 is not in the list." },
      { input: "3 2\n1 2 3\n3 0\n", explanation: "A list turned zero times is still sorted." },
    ],
    edge: ["1 2\n5\n5 6\n", "2 2\n9 1\n1 9\n", "5 5\n3 4 5 1 2\n1 2 3 4 5\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [30, 300], [8000, 10000]);
      const q = pickN(r, size, [1, 8], [30, 300], [8000, 10000]);
      const hi = size === "small" ? 30 : 1_000_000_000;
      const a = r.distinct(n, -hi, hi).sort((x, y) => x - y);
      const k = r.int(0, n - 1);
      const turned = [...a.slice(k), ...a.slice(0, k)];
      const qs = Array.from({ length: q }, () => (r.bool(0.6) ? r.pick(a) : r.int(-hi, hi)));
      return `${n} ${q}\n${join(turned)}\n${join(qs)}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const q = rd.num();
      const a = rd.nums(n);
      const out: number[] = [];
      for (let k = 0; k < q; k++) {
        const x = rd.num();
        let lo = 0;
        let hi = n - 1;
        let ans = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (a[mid] === x) {
            ans = mid;
            break;
          }
          if (a[lo] <= a[mid]) {
            if (a[lo] <= x && x < a[mid]) hi = mid - 1;
            else lo = mid + 1;
          } else if (a[mid] < x && x <= a[hi]) lo = mid + 1;
          else hi = mid - 1;
        }
        out.push(ans);
      }
      return out.join("\n");
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const q = rd.num();
      const a = rd.nums(n);
      return rd
        .nums(q)
        .map((x) => a.indexOf(x))
        .join("\n");
    },
  },
  {
    slug: "count-the-atolls",
    title: "Count the Atolls",
    difficulty: "Medium",
    tags: ["DFS / BFS", "Graphs"],
    statement: `A satellite photo of an ocean is an r × c grid in which \`#\` is land and \`.\` is water. Land cells that share a side belong to the same island; touching only at a corner does not connect them.

Print the number of islands and the area (number of cells) of the largest island. If there is no land at all, print \`0 0\`.`,
    input: "The first line holds r and c. Each of the next r lines holds c characters.",
    output: "Print the island count and the largest area, separated by a space.",
    constraints: ["1 ≤ r, c ≤ 100"],
    samples: [
      {
        input: "4 5\n##..#\n#...#\n..#..\n.##.#\n",
        explanation: "The islands have areas 3 (top left), 2 (right edge), 3 (bottom middle) and 1 (bottom right corner).",
      },
      { input: "2 2\n..\n..\n", explanation: "Only water." },
    ],
    edge: ["1 1\n#\n", "1 1\n.\n", "3 3\n#.#\n.#.\n#.#\n", `100 100\n${Array(100).fill("#".repeat(100)).join("\n")}\n`],
    gen: (r, size) => {
      const rows = pickN(r, size, [1, 5], [8, 30], [80, 100]);
      const cols = pickN(r, size, [1, 5], [8, 30], [80, 100]);
      return `${rows} ${cols}\n${grid(r, rows, cols, r.pick([0.3, 0.45, 0.6])).join("\n")}\n`;
    },
    solve: (inp) => {
      const ls = lines(inp);
      const [R, C] = ls[0].split(/\s+/).map(Number);
      const g = ls.slice(1, R + 1).map((l) => l.trim());
      const seen = new Uint8Array(R * C);
      let count = 0;
      let best = 0;
      for (let i = 0; i < R; i++)
        for (let j = 0; j < C; j++) {
          if (g[i][j] !== "#" || seen[i * C + j]) continue;
          count++;
          let area = 0;
          const st = [i * C + j];
          seen[i * C + j] = 1;
          while (st.length) {
            const cell = st.pop()!;
            area++;
            const x = Math.floor(cell / C);
            const y = cell % C;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= R || ny >= C || g[nx][ny] !== "#" || seen[nx * C + ny]) continue;
              seen[nx * C + ny] = 1;
              st.push(nx * C + ny);
            }
          }
          best = Math.max(best, area);
        }
      return `${count} ${best}`;
    },
  },
  {
    slug: "courier-in-the-maze",
    title: "Courier in the Maze",
    difficulty: "Medium",
    tags: ["DFS / BFS"],
    statement: `A courier starts on the cell marked \`S\` of a rectangular maze and must deliver a parcel to the cell marked \`E\`. Each move goes one cell up, down, left or right. Walls (\`#\`) cannot be entered; open cells are \`.\`.

Print the minimum number of moves needed, or -1 if \`E\` cannot be reached.`,
    input: "The first line holds r and c. Each of the next r lines holds c characters. There is exactly one S and one E.",
    output: "Print the minimum number of moves, or -1.",
    constraints: ["1 ≤ r, c ≤ 100", "r · c ≥ 2"],
    samples: [
      { input: "4 5\nS..#.\n.#...\n.#.#.\n...#E\n", explanation: "Go right twice, down once, right twice, then down twice: 7 moves. The route down the left column is longer." },
      { input: "2 3\nS#E\n.#.\n", explanation: "The middle column is a solid wall." },
    ],
    edge: ["1 2\nSE\n", "1 3\nS#E\n", "2 2\nS.\n.E\n", `3 100\nS${".".repeat(99)}\n${"#".repeat(99)}.\nE${".".repeat(99)}\n`],
    gen: (r, size) => {
      const rows = pickN(r, size, [1, 5], [8, 30], [80, 100]);
      let cols = pickN(r, size, [2, 6], [8, 30], [80, 100]);
      if (rows * cols < 2) cols = 2;
      const g = grid(r, rows, cols, r.pick([0.15, 0.25, 0.35])).map((l) => [...l]);
      const a = r.int(0, rows * cols - 1);
      let b = r.int(0, rows * cols - 1);
      while (b === a) b = r.int(0, rows * cols - 1);
      g[Math.floor(a / cols)][a % cols] = "S";
      g[Math.floor(b / cols)][b % cols] = "E";
      return `${rows} ${cols}\n${g.map((l) => l.join("")).join("\n")}\n`;
    },
    solve: (inp) => {
      const ls = lines(inp);
      const [R, C] = ls[0].split(/\s+/).map(Number);
      const g = ls.slice(1, R + 1).map((l) => l.trim());
      const dist = new Int32Array(R * C).fill(-1);
      let start = 0;
      let end = 0;
      for (let i = 0; i < R; i++)
        for (let j = 0; j < C; j++) {
          if (g[i][j] === "S") start = i * C + j;
          if (g[i][j] === "E") end = i * C + j;
        }
      const q = [start];
      dist[start] = 0;
      for (let h = 0; h < q.length; h++) {
        const cell = q[h];
        const x = Math.floor(cell / C);
        const y = cell % C;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= R || ny >= C || g[nx][ny] === "#" || dist[nx * C + ny] >= 0) continue;
          dist[nx * C + ny] = dist[cell] + 1;
          q.push(nx * C + ny);
        }
      }
      return String(dist[end]);
    },
  },
  {
    slug: "prerequisite-planner",
    title: "Prerequisite Planner",
    difficulty: "Medium",
    tags: ["Graphs", "Heap"],
    statement: `A degree has n courses numbered 1 to n and m prerequisite rules. The rule \`a b\` means course a must be finished before course b can start. Rules may repeat.

Find an order in which to take all n courses that respects every rule. Many orders may work. Print the lexicographically smallest one, which means that at every step you take the lowest-numbered course whose prerequisites are all done. If the rules contain a cycle, no order exists: print \`IMPOSSIBLE\`.`,
    input: "The first line holds n and m. Each of the next m lines holds a rule a b (a ≠ b).",
    output: "Print the n course numbers in order on one line, or IMPOSSIBLE.",
    constraints: ["1 ≤ n ≤ 10^4", "0 ≤ m ≤ 2·10^4"],
    samples: [
      { input: "5 4\n2 1\n3 1\n4 5\n2 4\n", explanation: "Courses 2 and 3 are free at the start, so take 2. That unlocks 4, but 3 is smaller. Taking 3 unlocks 1, which is now the smallest, then 4 and finally 5." },
      { input: "3 3\n1 2\n2 3\n3 1\n", explanation: "Each course waits on another in a circle, so none can ever start." },
    ],
    edge: ["1 0\n", "2 1\n2 1\n", "2 2\n1 2\n1 2\n", "3 2\n1 2\n2 1\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 7], [20, 200], [8000, 10000]);
      const m = n === 1 ? 0 : pickN(r, size, [0, 8], [20, 300], [15000, 20000]);
      const order = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
      const pos = new Array(n + 1);
      order.forEach((c, i) => (pos[c] = i));
      const rules: string[] = [];
      const cyclic = r.bool(0.25);
      for (let k = 0; k < m; k++) {
        let a = r.int(1, n);
        let b = r.int(1, n);
        while (b === a) b = r.int(1, n);
        if (pos[a] > pos[b]) [a, b] = [b, a];
        rules.push(`${a} ${b}`);
      }
      if (cyclic && n > 1 && rules.length) {
        const [a, b] = rules[r.int(0, rules.length - 1)].split(" ");
        rules.push(`${b} ${a}`);
      }
      r.shuffle(rules);
      return `${n} ${rules.length}\n${rules.join("\n")}${rules.length ? "\n" : ""}`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const m = rd.num();
      const adj: number[][] = Array.from({ length: n + 1 }, () => []);
      const indeg = new Array(n + 1).fill(0);
      for (let k = 0; k < m; k++) {
        const a = rd.num();
        const b = rd.num();
        adj[a].push(b);
        indeg[b]++;
      }
      const h = new MinHeap<number>((x, y) => x < y);
      for (let i = 1; i <= n; i++) if (!indeg[i]) h.push(i);
      const out: number[] = [];
      while (h.size) {
        const u = h.pop()!;
        out.push(u);
        for (const v of adj[u]) if (--indeg[v] === 0) h.push(v);
      }
      return out.length === n ? join(out) : "IMPOSSIBLE";
    },
  },
  {
    slug: "signal-across-the-towers",
    title: "Signal Across the Towers",
    difficulty: "Medium",
    tags: ["Graphs", "Heap"],
    statement: `There are n radio towers numbered 1 to n, connected by m one-way relays. The relay \`u v w\` forwards a signal from tower u to tower v in w milliseconds. At time 0 a signal leaves tower s, and every tower forwards it on all its relays as soon as it first receives it.

Print the time at which the last tower receives the signal, or -1 if some tower never receives it.`,
    input: "The first line holds n, m and s. Each of the next m lines holds a relay u v w.",
    output: "Print the time the last tower is reached, or -1.",
    constraints: ["1 ≤ n ≤ 10^4", "0 ≤ m ≤ 3·10^4", "1 ≤ w ≤ 1000"],
    samples: [
      { input: "4 5 1\n1 2 4\n1 3 1\n3 2 2\n2 4 5\n3 4 9\n", explanation: "Tower 3 hears at 1 ms, tower 2 at 3 ms (via 3, beating the direct 4 ms relay) and tower 4 at 8 ms via tower 2." },
      { input: "3 1 1\n1 2 7\n", explanation: "No relay leads to tower 3." },
    ],
    edge: ["1 0 1\n", "2 1 2\n1 2 5\n", "2 2 1\n1 2 5\n1 2 3\n", "3 3 1\n1 2 1\n2 3 1\n1 3 3\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 6], [20, 200], [6000, 10000]);
      const m = pickN(r, size, [0, 10], [n, 4 * n], [Math.min(30000, 2 * n), Math.min(30000, 3 * n)]);
      const s = r.int(1, n);
      const rows: string[] = [];
      if (r.bool(0.7) && n > 1) {
        // a random spanning arborescence from s keeps most tests reachable
        const order = r.shuffle(Array.from({ length: n }, (_, i) => i + 1).filter((x) => x !== s));
        const seen = [s];
        for (const v of order) {
          rows.push(`${r.pick(seen)} ${v} ${r.int(1, 1000)}`);
          seen.push(v);
        }
      }
      while (rows.length < m) rows.push(`${r.int(1, n)} ${r.int(1, n)} ${r.int(1, size === "small" ? 9 : 1000)}`);
      r.shuffle(rows);
      return `${n} ${rows.length} ${s}\n${rows.join("\n")}${rows.length ? "\n" : ""}`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const m = rd.num();
      const s = rd.num();
      const adj: [number, number][][] = Array.from({ length: n + 1 }, () => []);
      for (let k = 0; k < m; k++) {
        const u = rd.num();
        const v = rd.num();
        const w = rd.num();
        adj[u].push([v, w]);
      }
      const dist = new Array(n + 1).fill(Infinity);
      dist[s] = 0;
      const h = new MinHeap<[number, number]>((a, b) => a[0] < b[0]);
      h.push([0, s]);
      while (h.size) {
        const [d, u] = h.pop()!;
        if (d > dist[u]) continue;
        for (const [v, w] of adj[u])
          if (d + w < dist[v]) {
            dist[v] = d + w;
            h.push([dist[v], v]);
          }
      }
      let worst = 0;
      for (let i = 1; i <= n; i++) worst = Math.max(worst, dist[i]);
      return worst === Infinity ? "-1" : String(worst);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const m = rd.num();
      const s = rd.num();
      if (n > 60) return "skip";
      const e = Array.from({ length: m }, () => [rd.num(), rd.num(), rd.num()]);
      const d = new Array(n + 1).fill(Infinity);
      d[s] = 0;
      for (let it = 0; it < n; it++) for (const [u, v, w] of e) if (d[u] + w < d[v]) d[v] = d[u] + w;
      const worst = Math.max(...d.slice(1));
      return worst === Infinity ? "-1" : String(worst);
    },
  },
  {
    slug: "leaderboard-cutoff",
    title: "Leaderboard Cutoff",
    difficulty: "Medium",
    tags: ["Heap"],
    statement: `Scores arrive one at a time during a tournament, and prizes go to the k highest scores. After each new score arrives, print the current prize cutoff: the k-th highest score seen so far, counting equal scores separately. If fewer than k scores have arrived, print -1.

Re-sorting after every score is too slow. Keep only the k scores that matter.`,
    input: "The first line holds n and k. The second line holds the n scores in arrival order.",
    output: "Print n integers on one line: the cutoff after each arrival.",
    constraints: ["1 ≤ k ≤ n ≤ 2·10^4", "0 ≤ score ≤ 10^9"],
    samples: [
      { input: "6 3\n50 20 70 40 90 60\n", explanation: "After three scores the top three are 70, 50, 20, so the cutoff is 20. Then 40 pushes out 20, 90 pushes out 40, and 60 pushes out 50." },
      { input: "3 1\n5 9 2\n", explanation: "With k = 1 the cutoff is simply the best score so far." },
    ],
    edge: ["1 1\n0\n", "4 2\n7 7 7 7\n", "5 5\n1 2 3 4 5\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [30, 300], [15000, 20000]);
      const k = r.int(1, Math.min(n, r.pick([1, 3, 10, n])));
      return `${n} ${k}\n${join(r.ints(n, 0, size === "small" ? 20 : 1_000_000_000))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const k = rd.num();
      const h = new MinHeap<number>((a, b) => a < b);
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        const x = rd.num();
        if (h.size < k) h.push(x);
        else if (x > h.peek()!) {
          h.pop();
          h.push(x);
        }
        out.push(h.size < k ? -1 : h.peek()!);
      }
      return join(out);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 400) return "skip";
      const k = rd.num();
      const a = rd.nums(n);
      return join(a.map((_, i) => (i + 1 < k ? -1 : a.slice(0, i + 1).sort((x, y) => y - x)[k - 1])));
    },
  },
  {
    slug: "loop-in-the-chain",
    title: "Loop in the Chain",
    difficulty: "Medium",
    tags: ["Linked List", "Two Pointers"],
    statement: `There are n nodes numbered 1 to n, and node i points to node next_i (0 means no next node). Start at node h and keep following the pointers. Either you reach a node with no next node, or you end up going around a loop forever.

If there is a loop, print the index of the first node of the loop (the first node you would visit twice) and the number of nodes in the loop. Otherwise print \`NO LOOP\`. Nodes that cannot be reached from h do not matter. Can you do it with O(1) extra memory?`,
    input: "The first line holds n and h. The second line holds next_1 … next_n.",
    output: "Print the loop's first node and its length separated by a space, or NO LOOP.",
    constraints: ["1 ≤ n ≤ 2·10^4", "0 ≤ next_i ≤ n"],
    samples: [
      { input: "6 1\n2 3 4 5 6 3\n", explanation: "The walk is 1 → 2 → 3 → 4 → 5 → 6 → 3 → …, so the loop starts at node 3 and has 4 nodes (3, 4, 5, 6)." },
      { input: "3 2\n0 3 0\n", explanation: "2 → 3 and then the chain ends." },
    ],
    edge: ["1 1\n0\n", "1 1\n1\n", "2 1\n2 1\n", "3 1\n2 3 3\n", "4 4\n0 1 2 3\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [20, 300], [15000, 20000]);
      const order = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
      const len = r.int(1, n);
      const nx = new Array(n + 1).fill(0);
      for (let k = 0; k + 1 < len; k++) nx[order[k]] = order[k + 1];
      if (r.bool(0.65)) nx[order[len - 1]] = order[r.int(0, len - 1)];
      for (let k = len; k < n; k++) nx[order[k]] = r.int(0, n); // unreachable noise
      return `${n} ${order[0]}\n${join(nx.slice(1))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const h = rd.num();
      const nx = [0, ...rd.nums(n)];
      let slow = h;
      let fast = h;
      for (;;) {
        if (!fast || !nx[fast]) return "NO LOOP";
        slow = nx[slow];
        fast = nx[nx[fast]];
        if (!fast) return "NO LOOP";
        if (slow === fast) break;
      }
      let len = 1;
      for (let c = nx[slow]; c !== slow; c = nx[c]) len++;
      let a = h;
      let b = slow;
      while (a !== b) {
        a = nx[a];
        b = nx[b];
      }
      return `${a} ${len}`;
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const h = rd.num();
      const nx = [0, ...rd.nums(n)];
      const step = new Map<number, number>();
      let c = h;
      let t = 0;
      while (c && !step.has(c)) {
        step.set(c, t++);
        c = nx[c];
      }
      if (!c) return "NO LOOP";
      return `${c} ${t - step.get(c)!}`;
    },
  },
  {
    slug: "fold-the-chain",
    title: "Fold the Chain",
    difficulty: "Medium",
    tags: ["Linked List", "Two Pointers"],
    statement: `A singly linked list with values L_1, L_2, …, L_n is stored as an array of nodes: node i holds a value v_i and a pointer next_i (0 marks the end). The list starts at node h.

Fold the list by rewiring it into the order L_1, L_n, L_2, L_(n−1), L_3, …, taking alternately from the front and from the back, and print the values in the new order. A neat in-place method: find the middle, reverse the second half, then weave the two halves together.`,
    input: "The first line holds n and h. Line i + 1 holds v_i and next_i.",
    output: "Print the n values of the folded list on one line.",
    constraints: ["1 ≤ n ≤ 10^4", "−10^9 ≤ v_i ≤ 10^9", "The pointers form one list from h that visits every node"],
    samples: [
      { input: "5 3\n7 0\n1 1\n2 4\n9 5\n4 2\n", explanation: "The list is 2 → 9 → 4 → 1 → 7 (starting at node 3). Folding gives 2, 7, 9, 1, 4." },
      { input: "1 1\n5 0\n", explanation: "A one-node list is already folded." },
    ],
    edge: ["2 2\n1 0\n2 1\n", "4 1\n1 2\n2 3\n3 4\n4 0\n", "3 1\n0 2\n0 3\n0 0\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 7], [20, 200], [6000, 10000]);
      const order = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
      const next = new Array(n + 1).fill(0);
      for (let k = 0; k + 1 < n; k++) next[order[k]] = order[k + 1];
      const lim = size === "small" ? 30 : 1_000_000_000;
      const rows = Array.from({ length: n }, (_, i) => `${r.int(-lim, lim)} ${next[i + 1]}`);
      return `${n} ${order[0]}\n${rows.join("\n")}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const h = rd.num();
      const v = [0];
      const nx = [0];
      for (let i = 1; i <= n; i++) {
        v.push(rd.num());
        nx.push(rd.num());
      }
      const vals: number[] = [];
      for (let c = h; c; c = nx[c]) vals.push(v[c]);
      const out: number[] = [];
      let i = 0;
      let j = vals.length - 1;
      while (i <= j) {
        out.push(vals[i++]);
        if (i <= j) out.push(vals[j--]);
      }
      return join(out);
    },
  },
  {
    slug: "exact-change",
    title: "Exact Change",
    difficulty: "Medium",
    tags: ["Dynamic Programming"],
    statement: `A vending machine must return exactly A cents of change using coins of n denominations, with an unlimited supply of each. Return the fewest coins possible.

Always grabbing the largest coin that fits does not always give the fewest coins. Print the minimum number of coins, or -1 if exact change is impossible.`,
    input: "The first line holds n and A. The second line holds the n distinct denominations.",
    output: "Print the minimum number of coins, or -1.",
    constraints: ["1 ≤ n ≤ 20", "1 ≤ denomination ≤ 10^4", "0 ≤ A ≤ 2·10^4"],
    samples: [
      { input: "3 30\n1 10 25\n", explanation: "Grabbing 25 first leaves 5 ones (6 coins), but three 10s make 30 with 3 coins." },
      { input: "2 7\n2 4\n", explanation: "Every combination of 2s and 4s is even, so 7 cannot be made." },
    ],
    edge: ["1 0\n5\n", "1 20000\n1\n", "1 9999\n2\n", "3 6\n1 3 4\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 4], [3, 10], [12, 20]);
      const hi = size === "small" ? 12 : size === "medium" ? 300 : 10000;
      const coins = r.distinct(n, size === "small" ? 1 : 2, hi);
      const A = r.int(0, size === "small" ? 40 : size === "medium" ? 2000 : 20000);
      return `${n} ${A}\n${join(coins)}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const A = rd.num();
      const c = rd.nums(n);
      const dp = new Array(A + 1).fill(Infinity);
      dp[0] = 0;
      for (let x = 1; x <= A; x++) for (const coin of c) if (coin <= x && dp[x - coin] + 1 < dp[x]) dp[x] = dp[x - coin] + 1;
      return dp[A] === Infinity ? "-1" : String(dp[A]);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const A = rd.num();
      if (A > 60) return "skip";
      const c = rd.nums(n);
      // breadth-first over amounts
      const seen = new Set([0]);
      let frontier = [0];
      for (let steps = 0; frontier.length; steps++) {
        if (frontier.includes(A)) return String(steps);
        const nxt: number[] = [];
        for (const f of frontier)
          for (const coin of c)
            if (f + coin <= A && !seen.has(f + coin)) {
              seen.add(f + coin);
              nxt.push(f + coin);
            }
        frontier = nxt;
      }
      return "-1";
    },
  },
];
