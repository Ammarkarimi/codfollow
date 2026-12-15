import { join, lines, MinHeap, pickN, reader, type ProblemDef } from "../lib";

export const HARD: ProblemDef[] = [
  {
    slug: "rain-over-the-skyline",
    title: "Rain over the Skyline",
    difficulty: "Hard",
    tags: ["Two Pointers", "Stack", "Arrays"],
    statement: `Buildings of width 1 stand side by side, and building i has height h_i. After a long rain, water settles in the dips between buildings. Water above a building can only stay if there is something at least as tall on both sides; anything else spills off the two ends of the street.

How many unit squares of water does the skyline hold? The water above building i rises to the smaller of the tallest building to its left and the tallest to its right. Two pointers moving inward compute this in one pass.`,
    input: "The first line holds n. The second line holds h_1 … h_n.",
    output: "Print the total amount of trapped water.",
    constraints: ["1 ≤ n ≤ 3000", "0 ≤ h_i ≤ 10^4"],
    samples: [
      { input: "6\n3 0 2 0 4 1\n", explanation: "Water rises to height 3 between the first building and the 4: 3 + 1 + 3 = 7 units above buildings 2, 3 and 4." },
      { input: "3\n1 2 3\n", explanation: "The street only rises, so all water runs off." },
    ],
    edge: ["1\n5\n", "2\n5 5\n", "3\n5 0 5\n", "5\n0 0 0 0 0\n", `3000\n${Array.from({ length: 3000 }, (_, i) => (i === 0 || i === 2999 ? 10000 : 0)).join(" ")}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 10], [30, 300], [2000, 3000]);
      const hi = size === "small" ? 6 : r.pick([20, 10000]);
      return `${n}\n${join(r.ints(n, 0, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const h = rd.nums(n);
      let l = 0;
      let r = n - 1;
      let lmax = 0;
      let rmax = 0;
      let water = 0;
      while (l < r) {
        if (h[l] < h[r]) {
          lmax = Math.max(lmax, h[l]);
          water += lmax - h[l++];
        } else {
          rmax = Math.max(rmax, h[r]);
          water += rmax - h[r--];
        }
      }
      return String(water);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 3000) return "skip";
      const h = rd.nums(n);
      let w = 0;
      for (let i = 0; i < n; i++) w += Math.min(Math.max(...h.slice(0, i + 1)), Math.max(...h.slice(i))) - h[i];
      return String(w);
    },
  },
  {
    slug: "biggest-billboard",
    title: "Biggest Billboard",
    difficulty: "Hard",
    tags: ["Stack", "Arrays"],
    statement: `A row of n buildings, each 1 unit wide, has heights h_1 … h_n. An advertiser wants to paint the largest possible rectangular billboard across the facades. The billboard's bottom edge sits on the ground, and it must lie entirely on the buildings, so its height cannot exceed the height of any building it covers.

Print the largest possible area. For every building, the widest billboard of exactly its height stretches to the nearest shorter building on each side. A monotonic stack finds those in one pass.`,
    input: "The first line holds n. The second line holds the n heights.",
    output: "Print the largest billboard area.",
    constraints: ["1 ≤ n ≤ 2500", "0 ≤ h_i ≤ 10^6", "The area can exceed 2^31"],
    samples: [
      { input: "7\n2 4 4 1 5 6 2\n", explanation: "Buildings 5 and 6 (heights 5 and 6) carry a 2-wide, 5-tall billboard of area 10. The two 4s only give 8." },
      { input: "1\n7\n", explanation: "One building: the billboard covers it entirely." },
    ],
    edge: ["1\n0\n", "3\n0 0 0\n", "5\n1 2 3 4 5\n", `2000\n${Array(2000).fill(1000000).join(" ")}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 9], [30, 300], [2000, 2500]);
      const hi = size === "small" ? 8 : r.pick([30, 1_000_000]);
      return `${n}\n${join(r.ints(n, 0, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const h = [...rd.nums(n), 0];
      const st: number[] = [];
      let best = 0;
      for (let i = 0; i <= n; i++) {
        while (st.length && h[st[st.length - 1]] >= h[i]) {
          const height = h[st.pop()!];
          const left = st.length ? st[st.length - 1] + 1 : 0;
          best = Math.max(best, height * (i - left));
        }
        st.push(i);
      }
      return String(best);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 1500) return "skip";
      const h = rd.nums(n);
      let best = 0;
      for (let i = 0; i < n; i++) {
        let m = Infinity;
        for (let j = i; j < n; j++) {
          m = Math.min(m, h[j]);
          best = Math.max(best, m * (j - i + 1));
        }
      }
      return String(best);
    },
  },
  {
    slug: "running-middle",
    title: "Running Middle",
    difficulty: "Hard",
    tags: ["Heap"],
    statement: `Numbers arrive one at a time. After each arrival, print the median of all numbers received so far. When the count is even, print the smaller of the two middle values (the lower median), so the answer is always one of the numbers.

Re-sorting after every arrival is too slow for long streams. Keep the smaller half in a max-heap and the larger half in a min-heap, and rebalance them after every insertion.`,
    input: "The first line holds n. The second line holds the n numbers in arrival order.",
    output: "Print n integers on one line: the lower median after each arrival.",
    constraints: ["1 ≤ n ≤ 1500", "−10^9 ≤ value ≤ 10^9"],
    samples: [
      { input: "6\n5 15 1 3 8 7\n", explanation: "Sorted prefixes: [5], [5 15], [1 5 15], [1 3 5 15], [1 3 5 8 15], [1 3 5 7 8 15]. Their lower medians are 5, 5, 5, 3, 5, 5." },
      { input: "3\n-1 -1 -1\n", explanation: "Repeated values are fine." },
    ],
    edge: ["1\n0\n", "2\n2 1\n", "4\n1 2 3 4\n", "4\n4 3 2 1\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 9], [30, 300], [1000, 1500]);
      const hi = size === "small" ? 9 : r.pick([100, size === "medium" ? 1_000_000_000 : 1_000_000]);
      return `${n}\n${join(r.ints(n, -hi, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const low = new MinHeap<number>((a, b) => a > b); // max-heap
      const high = new MinHeap<number>((a, b) => a < b);
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        const x = rd.num();
        if (!low.size || x <= low.peek()!) low.push(x);
        else high.push(x);
        if (low.size > high.size + 1) high.push(low.pop()!);
        else if (high.size > low.size) low.push(high.pop()!);
        out.push(low.peek()!);
      }
      return join(out);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 500) return "skip";
      const a = rd.nums(n);
      return join(a.map((_, i) => a.slice(0, i + 1).sort((x, y) => x - y)[Math.floor(i / 2)]));
    },
  },
  {
    slug: "smallest-covering-snippet",
    title: "Smallest Covering Snippet",
    difficulty: "Hard",
    tags: ["Sliding Window", "Hashing", "Strings"],
    statement: `Given a text s and a key k, find the shortest contiguous piece of s that contains every character of k, counting multiplicity: if k has two \`a\`s, the piece needs at least two \`a\`s.

If several shortest pieces exist, print the leftmost one. If no piece works, print \`NONE\`. Grow a window to the right until it covers the key, then shrink it from the left as far as it stays covering, and repeat.`,
    input: "The first line holds s and the second line holds k. Both consist of lowercase letters.",
    output: "Print the shortest covering piece, or NONE.",
    constraints: ["1 ≤ |s| ≤ 5000", "1 ≤ |k| ≤ 2000"],
    samples: [
      { input: "thequickbrownfox\nofx\n", explanation: "The last three letters \"fox\" contain o, f and x. No shorter piece can hold three different letters." },
      { input: "banana\nnn\n", explanation: "Two n's are needed. \"nan\" (positions 3–5) is the shortest piece with both." },
      { input: "abc\nd\n", explanation: "The text has no d at all." },
    ],
    edge: ["a\na\n", "a\naa\n", "ab\nba\n", "aaabbbccc\nabc\n", "xyzzyx\nzz\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 10], [30, 300], [3000, 5000]);
      const alpha = size === "small" ? "abc" : r.pick(["abcd", "abcdefghijklmnopqrstuvwxyz"]);
      const s = r.word(n, alpha);
      const kl = r.int(1, Math.min(size === "large" ? 2000 : 8, n + 1));
      const k = r.bool(0.7) && kl <= n ? [...s.slice(r.int(0, n - kl), n)].slice(0, kl).sort(() => r.next() - 0.5).join("") : r.word(kl, alpha);
      return `${s}\n${k || "a"}\n`;
    },
    solve: (inp) => {
      const [s, k] = lines(inp).map((l) => l.trim());
      const need = new Array(26).fill(0);
      for (const c of k) need[c.charCodeAt(0) - 97]++;
      let missing = k.length;
      let bestL = -1;
      let bestLen = Infinity;
      let l = 0;
      for (let r = 0; r < s.length; r++) {
        if (need[s.charCodeAt(r) - 97]-- > 0) missing--;
        while (missing === 0) {
          if (r - l + 1 < bestLen) {
            bestLen = r - l + 1;
            bestL = l;
          }
          if (++need[s.charCodeAt(l) - 97] > 0) missing++;
          l++;
        }
      }
      return bestL < 0 ? "NONE" : s.slice(bestL, bestL + bestLen);
    },
    brute: (inp) => {
      const [s, k] = lines(inp).map((l) => l.trim());
      if (s.length > 300) return "skip";
      const need = new Map<string, number>();
      for (const c of k) need.set(c, (need.get(c) ?? 0) + 1);
      for (let len = 1; len <= s.length; len++)
        for (let i = 0; i + len <= s.length; i++) {
          const have = new Map<string, number>();
          for (const c of s.slice(i, i + len)) have.set(c, (have.get(c) ?? 0) + 1);
          if ([...need].every(([c, v]) => (have.get(c) ?? 0) >= v)) return s.slice(i, i + len);
        }
      return "NONE";
    },
  },
  {
    slug: "word-hunt",
    title: "Word Hunt",
    difficulty: "Hard",
    tags: ["Trie", "Backtracking"],
    statement: `A puzzle shows an r × c grid of letters and a list of w distinct words. A word is hidden in the grid if you can trace it by starting on any cell and repeatedly stepping to a horizontally or vertically adjacent cell, never using the same cell twice within one word.

Print every hidden word in alphabetical order, one per line, or \`NONE\` if no word is hidden. Searching for each word separately repeats a lot of work. Put the words in a trie and explore the grid once, pruning as soon as the current path is not a prefix of any word.`,
    input: "The first line holds r and c, followed by r lines of c lowercase letters. The next line holds w, followed by w lines with one word each.",
    output: "Print the hidden words in alphabetical order, or NONE.",
    constraints: ["1 ≤ r, c ≤ 10", "1 ≤ w ≤ 1000", "1 ≤ word length ≤ 10"],
    samples: [
      {
        input: "3 4\ncats\noxer\ndeal\n6\ncat\ncode\nsea\ntax\ndeer\nteal\n",
        explanation: "cat runs along the top row; code goes down the first column and turns right; tax and teal bend around the middle. sea and deer cannot be traced without jumps or reusing a cell.",
      },
      { input: "1 2\nab\n2\naba\nba\n", explanation: "\"aba\" would need the single a twice, which is not allowed." },
    ],
    edge: ["1 1\na\n1\na\n", "1 1\na\n1\nb\n", "2 2\naa\naa\n3\naaaa\naaaaa\naa\n"],
    gen: (r, size) => {
      const R = pickN(r, size, [1, 4], [4, 7], [9, 10]);
      const C = pickN(r, size, [1, 4], [4, 7], [9, 10]);
      const alpha = size === "small" ? "abc" : "abcdeilnorst";
      const g = Array.from({ length: R }, () => r.word(C, alpha));
      const w = pickN(r, size, [1, 6], [20, 100], [700, 1000]);
      const words = new Set<string>();
      let guard = 0;
      while (words.size < w && guard++ < w * 20) {
        if (r.bool(0.5)) {
          // trace a random path so some words are really there
          let x = r.int(0, R - 1);
          let y = r.int(0, C - 1);
          const used = new Set([x * C + y]);
          let word = g[x][y];
          const len = r.int(1, 10);
          while (word.length < len) {
            const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]]
              .map(([dx, dy]) => [x + dx, y + dy])
              .filter(([a, b]) => a >= 0 && b >= 0 && a < R && b < C && !used.has(a * C + b));
            if (!opts.length) break;
            [x, y] = r.pick(opts);
            used.add(x * C + y);
            word += g[x][y];
          }
          words.add(word);
        } else words.add(r.word(r.int(1, size === "small" ? 4 : 10), alpha));
      }
      const list = r.shuffle([...words]);
      return `${R} ${C}\n${g.join("\n")}\n${list.length}\n${list.join("\n")}\n`;
    },
    solve: (inp) => {
      const ls = lines(inp).map((l) => l.trim());
      const [R, C] = ls[0].split(/\s+/).map(Number);
      const g = ls.slice(1, 1 + R);
      const w = Number(ls[1 + R]);
      const words = ls.slice(2 + R, 2 + R + w);
      const kids: Map<string, number>[] = [new Map()];
      const end: (string | null)[] = [null];
      for (const word of words) {
        let node = 0;
        for (const ch of word) {
          let nx = kids[node].get(ch);
          if (nx === undefined) {
            nx = kids.length;
            kids.push(new Map());
            end.push(null);
            kids[node].set(ch, nx);
          }
          node = nx;
        }
        end[node] = word;
      }
      const found = new Set<string>();
      const used = new Uint8Array(R * C);
      const dfs = (x: number, y: number, node: number) => {
        const nx = kids[node].get(g[x][y]);
        if (nx === undefined) return;
        if (end[nx]) found.add(end[nx]!);
        used[x * C + y] = 1;
        if (x > 0 && !used[(x - 1) * C + y]) dfs(x - 1, y, nx);
        if (x + 1 < R && !used[(x + 1) * C + y]) dfs(x + 1, y, nx);
        if (y > 0 && !used[x * C + y - 1]) dfs(x, y - 1, nx);
        if (y + 1 < C && !used[x * C + y + 1]) dfs(x, y + 1, nx);
        used[x * C + y] = 0;
      };
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) dfs(i, j, 0);
      const out = [...found].sort();
      return out.length ? out.join("\n") : "NONE";
    },
    brute: (inp) => {
      const ls = lines(inp).map((l) => l.trim());
      const [R, C] = ls[0].split(/\s+/).map(Number);
      const g = ls.slice(1, 1 + R);
      const w = Number(ls[1 + R]);
      if (w > 120) return "skip";
      const words = ls.slice(2 + R, 2 + R + w);
      const has = (word: string) => {
        const used = new Set<number>();
        const go = (x: number, y: number, i: number): boolean => {
          if (x < 0 || y < 0 || x >= R || y >= C || used.has(x * C + y) || g[x][y] !== word[i]) return false;
          if (i === word.length - 1) return true;
          used.add(x * C + y);
          const ok = go(x + 1, y, i + 1) || go(x - 1, y, i + 1) || go(x, y + 1, i + 1) || go(x, y - 1, i + 1);
          used.delete(x * C + y);
          return ok;
        };
        for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (go(i, j, 0)) return true;
        return false;
      };
      const out = words.filter(has).sort();
      return out.length ? out.join("\n") : "NONE";
    },
  },
  {
    slug: "queens-on-a-damaged-board",
    title: "Queens on a Damaged Board",
    difficulty: "Hard",
    tags: ["Backtracking"],
    statement: `Place n queens on an n × n chessboard so that no two queens attack each other: no two may share a row, a column or a diagonal. Some squares of this board are damaged (\`x\`) and cannot hold a queen. Damaged squares do not block attacks, so queens still see straight across them.

Count the valid placements. Go row by row, keep track of the used columns and both diagonal directions, and skip damaged squares.`,
    input: "The first line holds n. Each of the next n lines holds n characters: . for a usable square and x for a damaged one.",
    output: "Print the number of valid placements.",
    constraints: ["1 ≤ n ≤ 10"],
    samples: [
      { input: "4\n....\n....\n....\n....\n", explanation: "An undamaged 4 × 4 board has exactly two placements, mirror images of each other." },
      { input: "4\n.x..\n....\n....\n....\n", explanation: "One of the two placements needs the damaged square in the top row, so only one survives." },
    ],
    edge: ["1\n.\n", "1\nx\n", "2\n..\n..\n", "3\n...\n...\n...\n", `10\n${Array(10).fill("..........").join("\n")}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 5], [6, 8], [9, 10]);
      const p = r.pick([0, 0.05, 0.15, 0.3]);
      const rows = Array.from({ length: n }, () => Array.from({ length: n }, () => (r.bool(p) ? "x" : ".")).join(""));
      return `${n}\n${rows.join("\n")}\n`;
    },
    plan: ["small", "small", "small", "medium", "medium", "medium", "large", "large"],
    solve: (inp) => {
      const ls = lines(inp).map((l) => l.trim());
      const n = Number(ls[0]);
      const g = ls.slice(1, n + 1);
      let count = 0;
      const col = new Uint8Array(n);
      const d1 = new Uint8Array(2 * n);
      const d2 = new Uint8Array(2 * n);
      const go = (row: number) => {
        if (row === n) {
          count++;
          return;
        }
        for (let c = 0; c < n; c++) {
          if (g[row][c] === "x" || col[c] || d1[row + c] || d2[row - c + n]) continue;
          col[c] = d1[row + c] = d2[row - c + n] = 1;
          go(row + 1);
          col[c] = d1[row + c] = d2[row - c + n] = 0;
        }
      };
      go(0);
      return String(count);
    },
    brute: (inp) => {
      const ls = lines(inp).map((l) => l.trim());
      const n = Number(ls[0]);
      if (n > 7) return "skip";
      const g = ls.slice(1, n + 1);
      // try every column assignment (permutations implicitly via n^n with checks)
      let count = 0;
      const pos: number[] = [];
      const rec = (row: number) => {
        if (row === n) {
          for (let a = 0; a < n; a++)
            for (let b = a + 1; b < n; b++) if (pos[a] === pos[b] || Math.abs(pos[a] - pos[b]) === b - a) return;
          count++;
          return;
        }
        for (let c = 0; c < n; c++) {
          if (g[row][c] === "x") continue;
          pos[row] = c;
          rec(row + 1);
        }
      };
      rec(0);
      return String(count);
    },
  },
  {
    slug: "delivery-loop",
    title: "Delivery Loop",
    difficulty: "Hard",
    tags: ["Dynamic Programming", "Bit Manipulation"],
    statement: `A courier starts at address 1, must visit each of the other n − 1 addresses exactly once, and then return to address 1. The travel time from address i to address j is t_ij. Times are not necessarily symmetric, because one-way streets exist.

Find the minimum total travel time of such a loop. Trying all (n − 1)! orders is far too slow even for n = 12. Instead, let dp[set][last] be the best time to start at 1, visit exactly the addresses in set and stand at last. Store set as a bitmask.`,
    input: "The first line holds n. Each of the next n lines holds n integers: row i is t_i1 … t_in (t_ii = 0).",
    output: "Print the minimum loop time.",
    constraints: ["1 ≤ n ≤ 12", "0 ≤ t_ij ≤ 10^4"],
    samples: [
      { input: "4\n0 4 8 3\n5 0 2 9\n7 6 0 4\n2 8 5 0\n", explanation: "1 → 2 → 3 → 4 → 1 takes 4 + 2 + 4 + 2 = 12. The other five orders take 19 to 25." },
      { input: "1\n0\n", explanation: "With a single address the courier never leaves." },
    ],
    edge: ["2\n0 7\n3 0\n", "3\n0 1 1\n1 0 1\n1 1 0\n", "3\n0 10000 0\n0 0 10000\n10000 0 0\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 5], [6, 9], [11, 12]);
      const hi = r.pick([10, 100, 10000]);
      const rows = Array.from({ length: n }, (_, i) => join(Array.from({ length: n }, (_, j) => (i === j ? 0 : r.int(0, hi)))));
      return `${n}\n${rows.join("\n")}\n`;
    },
    plan: ["small", "small", "small", "medium", "medium", "medium", "large", "large"],
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const t = Array.from({ length: n }, () => rd.nums(n));
      if (n === 1) return "0";
      const FULL = 1 << n;
      const dp = new Float64Array(FULL * n).fill(Infinity);
      dp[1 * n + 0] = 0;
      for (let mask = 1; mask < FULL; mask += 2) {
        for (let last = 0; last < n; last++) {
          const cur = dp[mask * n + last];
          if (cur === Infinity) continue;
          for (let nx = 1; nx < n; nx++) {
            if (mask & (1 << nx)) continue;
            const m2 = mask | (1 << nx);
            const v = cur + t[last][nx];
            if (v < dp[m2 * n + nx]) dp[m2 * n + nx] = v;
          }
        }
      }
      let best = Infinity;
      for (let last = 1; last < n; last++) best = Math.min(best, dp[(FULL - 1) * n + last] + t[last][0]);
      return String(best);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 8) return "skip";
      const t = Array.from({ length: n }, () => rd.nums(n));
      if (n === 1) return "0";
      let best = Infinity;
      const rest = Array.from({ length: n - 1 }, (_, i) => i + 1);
      const perm = (arr: number[], k: number) => {
        if (k === arr.length) {
          let s = t[0][arr[0]];
          for (let i = 0; i + 1 < arr.length; i++) s += t[arr[i]][arr[i + 1]];
          s += t[arr[arr.length - 1]][0];
          best = Math.min(best, s);
          return;
        }
        for (let i = k; i < arr.length; i++) {
          [arr[k], arr[i]] = [arr[i], arr[k]];
          perm(arr, k + 1);
          [arr[k], arr[i]] = [arr[i], arr[k]];
        }
      };
      perm(rest, 0);
      return String(best);
    },
  },
  {
    slug: "fragile-roads",
    title: "Fragile Roads",
    difficulty: "Hard",
    tags: ["Graphs", "DFS / BFS"],
    statement: `A region has n towns and m two-way roads. No road joins a town to itself and no two roads join the same pair of towns. The network does not have to be connected.

A road is fragile if closing it would split two towns that can currently reach each other. List every fragile road. A single depth-first search that records, for each town, the earliest discovery time reachable from its subtree finds them all in linear time.`,
    input: "The first line holds n and m. Each of the next m lines holds a road u v.",
    output: "Print the number of fragile roads, then each fragile road as u v with u < v, sorted by u and then by v.",
    constraints: ["1 ≤ n ≤ 1000", "0 ≤ m ≤ 2000"],
    samples: [
      { input: "6 7\n1 2\n2 3\n3 1\n3 4\n4 5\n5 6\n6 4\n", explanation: "Towns 1–2–3 and 4–5–6 each form a loop, so their roads have backups. Only the road 3–4 links the two loops." },
      { input: "4 2\n1 2\n3 4\n", explanation: "Each road is the only link between its two towns." },
    ],
    edge: ["1 0\n", "2 1\n2 1\n", "3 3\n1 2\n2 3\n1 3\n", "4 3\n1 2\n2 3\n3 4\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 7], [20, 200], [800, 1000]);
      const seen = new Set<string>();
      const rows: string[] = [];
      const add = (u: number, v: number) => {
        if (u === v) return;
        const key = u < v ? `${u} ${v}` : `${v} ${u}`;
        if (seen.has(key)) return;
        seen.add(key);
        rows.push(r.bool() ? `${u} ${v}` : `${v} ${u}`);
      };
      // a random forest plus a few extra local edges creates a mix of loops and bridges
      const perm = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
      for (let k = 1; k < n; k++) if (r.bool(0.9)) add(perm[k], perm[r.int(Math.max(0, k - 5), k - 1)]);
      const extra = pickN(r, size, [0, 3], [5, n / 2], [n / 4, n / 2]);
      for (let k = 0; k < extra; k++) {
        const i = r.int(0, n - 1);
        add(perm[i], perm[Math.min(n - 1, i + r.int(1, 6))]);
      }
      r.shuffle(rows);
      return `${n} ${rows.length}\n${rows.join("\n")}${rows.length ? "\n" : ""}`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const m = rd.num();
      const eu: number[] = [];
      const ev: number[] = [];
      const adj: [number, number][][] = Array.from({ length: n + 1 }, () => []);
      for (let k = 0; k < m; k++) {
        const u = rd.num();
        const v = rd.num();
        eu.push(u);
        ev.push(v);
        adj[u].push([v, k]);
        adj[v].push([u, k]);
      }
      const tin = new Array(n + 1).fill(0);
      const low = new Array(n + 1).fill(0);
      let timer = 0;
      const bridges: [number, number][] = [];
      for (let s = 1; s <= n; s++) {
        if (tin[s]) continue;
        // iterative DFS: stack of [node, parentEdge, nextIndex]
        const st: [number, number, number][] = [[s, -1, 0]];
        tin[s] = low[s] = ++timer;
        while (st.length) {
          const top = st[st.length - 1];
          const [u, pe] = top;
          if (top[2] < adj[u].length) {
            const [v, id] = adj[u][top[2]++];
            if (id === pe) continue;
            if (tin[v]) low[u] = Math.min(low[u], tin[v]);
            else {
              tin[v] = low[v] = ++timer;
              st.push([v, id, 0]);
            }
          } else {
            st.pop();
            if (st.length) {
              const p = st[st.length - 1][0];
              low[p] = Math.min(low[p], low[u]);
              if (low[u] > tin[p]) bridges.push([Math.min(eu[pe], ev[pe]), Math.max(eu[pe], ev[pe])]);
            }
          }
        }
      }
      bridges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      return [String(bridges.length), ...bridges.map((b) => join(b))].join("\n");
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const m = rd.num();
      if (m > 150) return "skip";
      const e = Array.from({ length: m }, () => [rd.num(), rd.num()]);
      const comps = (skip: number) => {
        const p = Array.from({ length: n + 1 }, (_, i) => i);
        const f = (x: number): number => (p[x] === x ? x : (p[x] = f(p[x])));
        let c = n;
        e.forEach(([u, v], i) => {
          if (i === skip) return;
          const a = f(u);
          const b = f(v);
          if (a !== b) {
            p[a] = b;
            c--;
          }
        });
        return c;
      };
      const base = comps(-1);
      const out = e
        .filter((_, i) => comps(i) > base)
        .map(([u, v]) => [Math.min(u, v), Math.max(u, v)])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      return [String(out.length), ...out.map((x) => join(x))].join("\n");
    },
  },
  {
    slug: "wildcard-matcher",
    title: "Wildcard Matcher",
    difficulty: "Hard",
    tags: ["Dynamic Programming", "Strings"],
    statement: `A file-search tool supports patterns with two wildcards: \`?\` matches exactly one character, and \`*\` matches any sequence of characters, including the empty one. All other pattern characters match only themselves.

For each query, decide whether the pattern matches the whole text, not just part of it. Let match[i][j] say whether the first i pattern characters match the first j text characters. A \`*\` either matches nothing or swallows one more text character.`,
    input: "The first line holds t. Then come t pairs of lines: a pattern (lowercase letters, ? and *) followed by a text (lowercase letters). Neither line is empty.",
    output: "Print YES or NO for each query.",
    constraints: ["1 ≤ t ≤ 20", "1 ≤ pattern length, text length ≤ 400"],
    samples: [
      { input: "3\na*d\nabcd\n?b*\nab\nc*?\nc\n", explanation: "* can absorb \"bc\" in the first query and nothing in the second. In the third, ? still needs one character after the c, and there is none." },
      { input: "1\n*\nxyz\n", explanation: "A lone * matches any text." },
    ],
    edge: ["1\na\na\n", "1\n?\nab\n", "1\n**a**\na\n", "1\n*a*b\nba\n", `1\n${"*a".repeat(200)}\n${"a".repeat(400)}\n`],
    gen: (r, size) => {
      const t = pickN(r, size, [1, 4], [5, 10], [15, 20]);
      const maxLen = size === "small" ? 6 : size === "medium" ? 40 : 400;
      const alpha = r.pick(["ab", "abc"]);
      const out: string[] = [];
      for (let k = 0; k < t; k++) {
        const text = r.word(r.int(1, maxLen), alpha);
        let pat = "";
        if (r.bool(0.6)) {
          // derive the pattern from the text so matches are common
          let i = 0;
          while (i < text.length) {
            const roll = r.next();
            if (roll < 0.15) {
              pat += "*";
              i += r.int(0, 3);
            } else if (roll < 0.3) {
              pat += "?";
              i++;
            } else pat += text[i++];
          }
          if (r.bool(0.3)) pat += r.pick(["*", "?", "a"]);
          if (!pat) pat = "*";
        } else {
          const len = r.int(1, maxLen);
          for (let i = 0; i < len; i++) pat += r.next() < 0.2 ? "*" : r.next() < 0.2 ? "?" : alpha[r.int(0, alpha.length - 1)];
        }
        out.push(pat.slice(0, 400), text);
      }
      return `${t}\n${out.join("\n")}\n`;
    },
    solve: (inp) => {
      const ls = lines(inp).map((l) => l.trim());
      const t = Number(ls[0]);
      const res: string[] = [];
      for (let k = 0; k < t; k++) {
        const p = ls[1 + 2 * k];
        const s = ls[2 + 2 * k];
        let prev = new Uint8Array(s.length + 1);
        prev[0] = 1;
        for (let i = 1; i <= p.length; i++) {
          const cur = new Uint8Array(s.length + 1);
          const c = p[i - 1];
          if (c === "*") cur[0] = prev[0];
          for (let j = 1; j <= s.length; j++) {
            if (c === "*") cur[j] = prev[j] || cur[j - 1] ? 1 : 0;
            else cur[j] = prev[j - 1] && (c === "?" || c === s[j - 1]) ? 1 : 0;
          }
          prev = cur;
        }
        res.push(prev[s.length] ? "YES" : "NO");
      }
      return res.join("\n");
    },
    brute: (inp) => {
      const ls = lines(inp).map((l) => l.trim());
      const t = Number(ls[0]);
      const res: string[] = [];
      for (let k = 0; k < t; k++) {
        const p = ls[1 + 2 * k];
        const s = ls[2 + 2 * k];
        if (p.length > 60 || s.length > 60) return "skip";
        const re = new RegExp(`^${[...p].map((c) => (c === "*" ? ".*" : c === "?" ? "." : c)).join("")}$`);
        res.push(re.test(s) ? "YES" : "NO");
      }
      return res.join("\n");
    },
  },
  {
    slug: "cookies-by-rank",
    title: "Cookies by Rank",
    difficulty: "Hard",
    tags: ["Greedy", "Arrays"],
    statement: `n children sit in a row, each with a skill score. A teacher hands out cookies under two rules:

- every child gets at least one cookie;
- a child whose score is strictly higher than a neighbour's gets strictly more cookies than that neighbour.

What is the smallest total number of cookies? Two sweeps are enough: left to right to satisfy each child's left neighbour, then right to left for the right neighbour, keeping the larger requirement.`,
    input: "The first line holds n. The second line holds the n scores.",
    output: "Print the minimum total number of cookies.",
    constraints: ["1 ≤ n ≤ 2000", "0 ≤ score ≤ 10^9"],
    samples: [
      { input: "5\n1 3 4 4 2\n", explanation: "Hand out 1, 2, 3, 2, 1 cookies for a total of 9. The two 4s are equal, so neither must beat the other." },
      { input: "3\n2 2 2\n", explanation: "Equal scores need nothing extra: one cookie each." },
    ],
    edge: ["1\n5\n", "2\n1 2\n", "5\n5 4 3 2 1\n", "6\n1 2 3 3 2 1\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 9], [30, 300], [1500, 2000]);
      const hi = size === "small" ? 4 : r.pick([10, 1_000_000]);
      const a = r.ints(n, 0, hi);
      if (size !== "small" && r.bool(0.3)) a.sort((x, y) => x - y);
      return `${n}\n${join(a)}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const a = rd.nums(n);
      const c = new Array(n).fill(1);
      for (let i = 1; i < n; i++) if (a[i] > a[i - 1]) c[i] = c[i - 1] + 1;
      for (let i = n - 2; i >= 0; i--) if (a[i] > a[i + 1]) c[i] = Math.max(c[i], c[i + 1] + 1);
      return String(c.reduce((x, y) => x + y, 0));
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 300) return "skip";
      const a = rd.nums(n);
      // relax constraints until stable
      const c = new Array(n).fill(1);
      for (let changed = true; changed; ) {
        changed = false;
        for (let i = 0; i < n; i++) {
          if (i > 0 && a[i] > a[i - 1] && c[i] <= c[i - 1]) {
            c[i] = c[i - 1] + 1;
            changed = true;
          }
          if (i + 1 < n && a[i] > a[i + 1] && c[i] <= c[i + 1]) {
            c[i] = c[i + 1] + 1;
            changed = true;
          }
        }
      }
      return String(c.reduce((x, y) => x + y, 0));
    },
  },
];
