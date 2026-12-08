import { join, lines, MinHeap, pickN, reader, type ProblemDef } from "../lib";

const MOD = 1_000_000_007;

export const EASY: ProblemDef[] = [
  {
    slug: "running-balance",
    title: "Running Balance",
    difficulty: "Easy",
    tags: ["Arrays", "Prefix Sum"],
    statement: `A small café opens with an empty cash drawer, so its balance starts at 0. During the day, n transactions are written down in order: a positive amount is money coming in and a negative amount is money going out. The drawer is allowed to dip below zero for a while (the owner covers it from her pocket).

Report the lowest balance the drawer ever shows, counting the opening balance of 0, and the balance at closing time.`,
    input: "The first line holds n. The second line holds the n transaction amounts a_1 … a_n.",
    output: "Print two integers separated by a space: the lowest balance and the closing balance.",
    constraints: ["1 ≤ n ≤ 2000", "−10^6 ≤ a_i ≤ 10^6"],
    samples: [
      { input: "5\n3 -5 2 -4 6\n", explanation: "The balance moves 0 → 3 → −2 → 0 → −4 → 2. The lowest point is −4 and the day closes at 2." },
      { input: "3\n4 1 7\n", explanation: "The balance only grows, so the lowest value is the opening 0. It closes at 12." },
    ],
    edge: ["1\n-1000000\n", "1\n0\n", "4\n-1 -1 -1 -1\n", "2\n1000000 -1000000\n", "3\n5 -5 5\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [50, 300], [1500, 2000]);
      const lim = size === "small" ? 10 : 1_000_000;
      return `${n}\n${join(r.ints(n, -lim, lim))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      let bal = 0;
      let low = 0;
      for (let i = 0; i < n; i++) {
        bal += rd.num();
        low = Math.min(low, bal);
      }
      return `${low} ${bal}`;
    },
  },
  {
    slug: "two-tickets-one-budget",
    title: "Two Tickets, One Budget",
    difficulty: "Easy",
    tags: ["Arrays", "Hashing"],
    statement: `A concert has n tickets left; ticket i costs p_i coins. You hold a gift card worth exactly B coins, and the card only works if it is spent in full on exactly two different tickets.

Count the unordered pairs of different tickets (i, j) with i < j whose prices add up to exactly B. Two tickets that happen to cost the same are still different tickets.`,
    input: "The first line holds n and B. The second line holds the n prices.",
    output: "Print the number of pairs.",
    constraints: ["2 ≤ n ≤ 2000", "1 ≤ p_i ≤ 10^9", "2 ≤ B ≤ 2·10^9", "Prices add up past 2^31, so use 64-bit sums in C++ and Java"],
    samples: [
      { input: "5 10\n3 7 5 5 2\n", explanation: "The tickets priced 3 and 7 form one pair and the two tickets priced 5 form another. The ticket priced 2 would need a partner priced 8." },
      { input: "4 6\n3 3 3 3\n", explanation: "Any two of the four tickets work, giving 4·3/2 = 6 pairs." },
    ],
    edge: ["2 2\n1 1\n", "2 5\n1 1\n", `1500 2000000000\n${Array(1500).fill(1_000_000_000).join(" ")}\n`, "3 4\n2 2 2\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [2, 8], [50, 300], [1500, 2000]);
      const hi = size === "small" ? 10 : size === "medium" ? 100 : 5000;
      const p = r.ints(n, 1, hi);
      const B = r.bool(0.8) ? p[r.int(0, n - 1)] + p[r.int(0, n - 1)] : r.int(2, 2 * hi);
      return `${n} ${B}\n${join(p)}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const B = rd.num();
      const seen = new Map<number, number>();
      let count = 0;
      for (let i = 0; i < n; i++) {
        const x = rd.num();
        count += seen.get(B - x) ?? 0;
        seen.set(x, (seen.get(x) ?? 0) + 1);
      }
      return String(count);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const B = rd.num();
      const p = rd.nums(n);
      let c = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (p[i] + p[j] === B) c++;
      return String(c);
    },
  },
  {
    slug: "mirror-phrase",
    title: "Mirror Phrase",
    difficulty: "Easy",
    tags: ["Strings", "Two Pointers"],
    statement: `A sign painter wants to know which phrases read the same from both ends. To decide, throw away every character that is not a letter or a digit, and treat uppercase and lowercase letters as equal. If what remains reads identically forwards and backwards, the phrase is a mirror phrase.

A phrase with no letters or digits at all counts as a mirror phrase. Try comparing from both ends inward without building a cleaned copy.`,
    input: "The first line holds t. Each of the next t lines holds one phrase. A phrase is made of printable ASCII characters, does not start or end with a space, and is never empty.",
    output: "For each phrase print YES if it is a mirror phrase, otherwise NO.",
    constraints: ["1 ≤ t ≤ 100", "1 ≤ phrase length ≤ 1000"],
    samples: [
      { input: "3\nStep on no pets!\nCoding is fun\n4ab, BA4\n", explanation: "\"steponnopets\" and \"4abba4\" read the same both ways; \"codingisfun\" does not." },
      { input: "1\n?!\n", explanation: "Nothing is left after removing the punctuation, which counts as a mirror phrase." },
    ],
    edge: ["1\na\n", "2\nA a\nAb\n", "1\n0P\n", "1\n...a...\n", "1\nab ...BA\n"],
    gen: (r, size) => {
      const t = pickN(r, size, [1, 4], [10, 30], [20, 30]);
      const maxLen = size === "small" ? 12 : size === "medium" ? 80 : 400;
      const noise = " ,.!?:;-'";
      const out: string[] = [];
      for (let k = 0; k < t; k++) {
        const half = r.word(r.int(0, maxLen), "abcdefXYZ0123");
        let core = r.bool(0.6) ? half + (r.bool() ? r.word(1, "abc9") : "") + [...half].reverse().join("") : r.word(r.int(1, maxLen * 2), "abcAB12");
        core = [...core].map((c) => (r.bool(0.3) ? c.toUpperCase() : c.toLowerCase())).join("");
        let s = "";
        for (const c of core) s += c + (r.bool(0.25) ? r.pick([...noise]) : "");
        s = s.trim();
        if (!s) s = "?";
        out.push(s);
      }
      return `${t}\n${out.join("\n")}\n`;
    },
    solve: (inp) => {
      const ls = lines(inp);
      const t = Number(ls[0]);
      const res: string[] = [];
      for (let k = 1; k <= t; k++) {
        const s = ls[k].toLowerCase().replace(/[^a-z0-9]/g, "");
        res.push(s === [...s].reverse().join("") ? "YES" : "NO");
      }
      return res.join("\n");
    },
  },
  {
    slug: "first-lone-letter",
    title: "First Lone Letter",
    difficulty: "Easy",
    tags: ["Strings", "Hashing"],
    statement: `You are given a string of lowercase English letters. Find the earliest position whose letter appears exactly once in the whole string.

Print that position counting from 1, or -1 if every letter in the string appears more than once.`,
    input: "A single line with the string s.",
    output: "Print one integer: the 1-based position, or -1.",
    constraints: ["1 ≤ |s| ≤ 10^4", "s contains only the letters a–z"],
    samples: [
      { input: "abacabad\n", explanation: "'a' appears four times and 'b' twice. 'c' at position 4 is the first letter that appears only once ('d' at position 8 is also lone, but later)." },
      { input: "zzyy\n", explanation: "Both letters repeat, so the answer is -1." },
    ],
    edge: ["q\n", "aa\n", "ab\n", `${"ab".repeat(4999)}c\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 10], [30, 300], [8000, 10000]);
      const alpha = size === "small" ? "abcd" : "abcdefghijklmnopqrstuvwxyz";
      let s = r.word(n, alpha);
      if (size !== "small" && r.bool(0.5)) {
        // every letter but one 'z' repeats, so the answer sits deep in the string
        s = r.word(n, "abcdefghijklmnopqrstuvwxy");
        const pos = r.int(0, n - 1);
        s = s.slice(0, pos) + "z" + s.slice(pos + 1);
      }
      return `${s}\n`;
    },
    solve: (inp) => {
      const s = inp.trim();
      const cnt = new Array(26).fill(0);
      for (let i = 0; i < s.length; i++) cnt[s.charCodeAt(i) - 97]++;
      for (let i = 0; i < s.length; i++) if (cnt[s.charCodeAt(i) - 97] === 1) return String(i + 1);
      return "-1";
    },
  },
  {
    slug: "bracket-ledger",
    title: "Bracket Ledger",
    difficulty: "Easy",
    tags: ["Stack", "Strings"],
    statement: `An accountant groups ledger entries with three kinds of brackets: ( ), [ ] and { }. A line is well-nested when every opening bracket is later closed by a bracket of the same kind, and groups close in the reverse order in which they were opened. So \`{[]}\` is fine, while \`([)]\` is not, because the square group closes after the round group that it started inside of.

For each line, decide whether it is well-nested.`,
    input: "The first line holds t. Each of the next t lines is a non-empty string made only of the characters ()[]{}.",
    output: "For each line print YES or NO.",
    constraints: ["1 ≤ t ≤ 50", "1 ≤ line length ≤ 4000"],
    samples: [
      { input: "4\n{[()()]}\n([)]\n((\n[]{}()\n", explanation: "Line 2 closes ( before [ although [ was opened later. Line 3 never closes its brackets. Lines 1 and 4 are well-nested." },
      { input: "1\n)(\n", explanation: "The first character closes a group that was never opened." },
    ],
    edge: ["1\n(\n", "1\n)\n", "1\n{}\n", "2\n[\n]\n", `1\n${"(".repeat(2000)}${")".repeat(2000)}\n`, `1\n${"[".repeat(2000)}${"]".repeat(1999)})\n`],
    gen: (r, size) => {
      const t = pickN(r, size, [1, 5], [10, 40], [8, 12]);
      const maxLen = size === "small" ? 8 : size === "medium" ? 60 : 1500;
      const open = "([{";
      const close = ")]}";
      const out: string[] = [];
      for (let k = 0; k < t; k++) {
        const len = r.int(1, maxLen);
        const st: number[] = [];
        let s = "";
        for (let i = 0; i < len; i++) {
          if (st.length && (r.bool(0.45) || st.length > len - i)) s += close[st.pop()!];
          else {
            const b = r.int(0, 2);
            st.push(b);
            s += open[b];
          }
        }
        while (st.length && r.bool(0.9)) s += close[st.pop()!];
        if (r.bool(0.3) && s.length > 1) {
          const i = r.int(0, s.length - 1);
          s = s.slice(0, i) + r.pick([..."()[]{}"]) + s.slice(i + 1);
        }
        out.push(s);
      }
      return `${t}\n${out.join("\n")}\n`;
    },
    solve: (inp) => {
      const ls = lines(inp);
      const t = Number(ls[0]);
      const pair: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
      const res: string[] = [];
      for (let k = 1; k <= t; k++) {
        const st: string[] = [];
        let ok = true;
        for (const c of ls[k].trim()) {
          if (c in pair) {
            if (st.pop() !== pair[c]) {
              ok = false;
              break;
            }
          } else st.push(c);
        }
        res.push(ok && !st.length ? "YES" : "NO");
      }
      return res.join("\n");
    },
    brute: (inp) => {
      const ls = lines(inp);
      const t = Number(ls[0]);
      const res: string[] = [];
      for (let k = 1; k <= t; k++) {
        let s = ls[k].trim();
        let prev = "";
        while (prev !== s) {
          prev = s;
          s = s.replace(/\(\)|\[\]|\{\}/g, "");
        }
        res.push(s === "" ? "YES" : "NO");
      }
      return res.join("\n");
    },
  },
  {
    slug: "merge-two-shelves",
    title: "Merge Two Shelves",
    difficulty: "Easy",
    tags: ["Linked List", "Two Pointers"],
    statement: `Two library shelves each hold books in non-decreasing order of catalogue number. Think of each shelf as a singly linked list read from left to right. Splice the two lists into one list that is still sorted, and print the catalogue numbers in the new order.

When the two shelves have books with the same number, take the one from the first shelf first. The printed output is the same either way, but this is what a stable merge does.`,
    input: "The first line holds n and m, the sizes of the two shelves. The second line holds the n numbers of the first shelf and the third line the m numbers of the second shelf (a line is empty when its shelf is empty).",
    output: "Print the n + m catalogue numbers of the merged shelf on one line.",
    constraints: ["0 ≤ n, m ≤ 1000", "n + m ≥ 1", "−10^9 ≤ value ≤ 10^9", "Both input lists are sorted in non-decreasing order"],
    samples: [
      { input: "3 4\n1 4 9\n2 4 5 10\n", explanation: "Walk both shelves with one finger each, always taking the smaller front book." },
      { input: "0 2\n\n-3 8\n", explanation: "The first shelf is empty, so the result is just the second shelf." },
    ],
    edge: ["1 0\n7\n\n", "2 2\n5 5\n5 5\n", "3 3\n1 2 3\n4 5 6\n", "3 3\n4 5 6\n1 2 3\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [0, 6], [20, 200], [600, 800]);
      let m = pickN(r, size, [0, 6], [20, 200], [600, 800]);
      if (n + m === 0) m = 1;
      const lim = size === "small" ? 20 : size === "medium" ? 1_000_000_000 : 1_000_000;
      const a = r.ints(n, -lim, lim).sort((x, y) => x - y);
      const b = r.ints(m, -lim, lim).sort((x, y) => x - y);
      return `${n} ${m}\n${join(a)}\n${join(b)}\n`;
    },
    solve: (inp) => {
      const ls = lines(inp);
      const [n, m] = ls[0].split(/\s+/).map(Number);
      const a = n ? ls[1].trim().split(/\s+/).map(Number) : [];
      const b = m ? (ls[2] ?? "").trim().split(/\s+/).map(Number) : [];
      const out: number[] = [];
      let i = 0;
      let j = 0;
      while (i < n || j < m) {
        if (j >= m || (i < n && a[i] <= b[j])) out.push(a[i++]);
        else out.push(b[j++]);
      }
      return join(out);
    },
    brute: (inp) => {
      const ls = lines(inp);
      const [n, m] = ls[0].split(/\s+/).map(Number);
      const a = n ? ls[1].trim().split(/\s+/).map(Number) : [];
      const b = m ? (ls[2] ?? "").trim().split(/\s+/).map(Number) : [];
      return join([...a, ...b].sort((x, y) => x - y));
    },
  },
  {
    slug: "reverse-the-chain",
    title: "Reverse the Chain",
    difficulty: "Easy",
    tags: ["Linked List"],
    statement: `A singly linked list is stored in an array of n nodes numbered 1 to n. Node i holds a value v_i and a pointer next_i to the node that follows it; a pointer of 0 marks the end of the list. The list starts at node h, and every node belongs to it exactly once.

Reverse the list by rewiring the pointers. Then print the index of the new head node and the values from the new head to the end.`,
    input: "The first line holds n and h. Line i + 1 (for i = 1 … n) holds v_i and next_i.",
    output: "Print the index of the new head on the first line, and the n values of the reversed list on the second line.",
    constraints: ["1 ≤ n ≤ 1000", "−10^9 ≤ v_i ≤ 10^9", "The pointers form one list that starts at h and visits every node"],
    samples: [
      {
        input: "4 2\n10 0\n20 4\n30 1\n40 3\n",
        explanation: "The list is node 2 (20) → node 4 (40) → node 3 (30) → node 1 (10). Reversed it starts at node 1: 10, 30, 40, 20.",
      },
      { input: "1 1\n5 0\n", explanation: "A single node is its own reversal." },
    ],
    edge: ["2 1\n1 2\n2 0\n", "2 2\n1 0\n2 1\n", "3 3\n-5 0\n-5 1\n-5 2\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 6], [20, 200], [800, 1000]);
      const order = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
      const next = new Array(n + 1).fill(0);
      for (let k = 0; k + 1 < n; k++) next[order[k]] = order[k + 1];
      const lim = size === "small" ? 50 : size === "medium" ? 1_000_000_000 : 1_000_000;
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
      let prev = 0;
      let cur = h;
      while (cur) {
        const t = nx[cur];
        nx[cur] = prev;
        prev = cur;
        cur = t;
      }
      const out: number[] = [];
      for (let c = prev; c; c = nx[c]) out.push(v[c]);
      return `${prev}\n${join(out)}`;
    },
  },
  {
    slug: "odd-sock-out",
    title: "Odd Sock Out",
    difficulty: "Easy",
    tags: ["Bit Manipulation", "Hashing"],
    statement: `After laundry day, n socks lie on the bed, each marked with a pattern ID. Every pattern occurs an even number of times, except for exactly one pattern that occurs an odd number of times.

Find that pattern. A counting map works, but there is a neat solution that uses only constant extra memory.`,
    input: "The first line holds n. The second line holds the n pattern IDs.",
    output: "Print the pattern ID that occurs an odd number of times.",
    constraints: ["1 ≤ n ≤ 2000 (n is odd)", "0 ≤ ID ≤ 10^9"],
    samples: [
      { input: "7\n4 1 2 1 2 4 4\n", explanation: "1 and 2 appear twice each; 4 appears three times." },
      { input: "1\n42\n", explanation: "A single sock is trivially the odd one out." },
    ],
    edge: ["3\n0 0 0\n", "3\n1000000000 7 7\n", "5\n9 9 9 9 3\n"],
    gen: (r, size) => {
      const pairs = pickN(r, size, [0, 4], [20, 150], [600, 800]);
      const hi = size === "small" ? 9 : 1_000_000_000;
      const ids: number[] = [];
      for (let k = 0; k < pairs; k++) {
        const x = r.int(0, hi);
        ids.push(x, x);
      }
      ids.push(r.int(0, hi));
      r.shuffle(ids);
      return `${ids.length}\n${join(ids)}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      let x = 0;
      for (let i = 0; i < n; i++) x ^= rd.num();
      return String(x);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const cnt = new Map<number, number>();
      for (const v of rd.nums(n)) cnt.set(v, (cnt.get(v) ?? 0) + 1);
      for (const [k, c] of cnt) if (c % 2) return String(k);
      return "?";
    },
  },
  {
    slug: "tile-the-hallway",
    title: "Tile the Hallway",
    difficulty: "Easy",
    tags: ["Math"],
    statement: `A hallway floor is a rectangle of w by h units. You want to cover it with identical square tiles whose side is a whole number of units, with no gaps, no overlaps and no cut tiles, and you want the tiles to be as large as possible.

For each hallway, print the side of the largest usable tile and the number of tiles needed.`,
    input: "The first line holds t. Each of the next t lines holds w and h.",
    output: "For each hallway print the tile side and the tile count, separated by a space.",
    constraints: ["1 ≤ t ≤ 1000", "1 ≤ w, h ≤ 2·10^6", "The tile count can exceed 2^31, so use 64-bit integers where needed"],
    samples: [
      { input: "3\n6 4\n7 7\n5 3\n", explanation: "A 6×4 floor takes 2×2 tiles: 3 across and 2 down, 6 tiles. A square floor is one tile. 5 and 3 share no factor, so only 1×1 tiles fit, 15 of them." },
      { input: "1\n12 18\n", explanation: "The largest common side is 6, giving 2·3 = 6 tiles." },
    ],
    edge: ["1\n1 1\n", "1\n2000000 1\n", "1\n2000000 1999999\n", "1\n1048576 2000000\n"],
    gen: (r, size) => {
      const t = pickN(r, size, [1, 5], [20, 100], [300, 400]);
      const hi = size === "small" ? 30 : 2_000_000;
      const rows = Array.from({ length: t }, () => {
        if (r.bool(0.5)) {
          const g = r.int(1, size === "small" ? 6 : 2000);
          const lim = Math.max(1, Math.floor(hi / g));
          return `${g * r.int(1, lim)} ${g * r.int(1, lim)}`;
        }
        return `${r.int(1, hi)} ${r.int(1, hi)}`;
      });
      return `${t}\n${rows.join("\n")}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const t = rd.num();
      const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
      const out: string[] = [];
      for (let k = 0; k < t; k++) {
        const w = rd.num();
        const h = rd.num();
        const g = gcd(w, h);
        out.push(`${g} ${(w / g) * (h / g)}`);
      }
      return out.join("\n");
    },
  },
  {
    slug: "best-stretch-of-days",
    title: "Best Stretch of Days",
    difficulty: "Easy",
    tags: ["Sliding Window", "Arrays"],
    statement: `A fitness tracker logged the number of steps you walked on each of n consecutive days. Your coach asks for your best stretch: the largest total number of steps over any k consecutive days.

Recomputing every window from scratch is slow for long logs. Slide the window instead.`,
    input: "The first line holds n and k. The second line holds the n daily step counts.",
    output: "Print the largest total over k consecutive days.",
    constraints: ["1 ≤ k ≤ n ≤ 2500", "0 ≤ steps ≤ 10^5"],
    samples: [
      { input: "6 3\n4000 9000 1000 7000 8000 2000\n", explanation: "The windows sum to 14000, 17000, 16000 and 17000. The best is 17000." },
      { input: "3 3\n5 5 5\n", explanation: "There is only one window: all three days." },
    ],
    edge: ["1 1\n0\n", "1 1\n100000\n", `5 1\n1 9 3 9 2\n`, `2000 2000\n${Array(2000).fill(100000).join(" ")}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [30, 300], [2000, 2500]);
      const k = r.int(1, n);
      return `${n} ${k}\n${join(r.ints(n, 0, size === "small" ? 20 : 100000))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const k = rd.num();
      const a = rd.nums(n);
      let s = 0;
      for (let i = 0; i < k; i++) s += a[i];
      let best = s;
      for (let i = k; i < n; i++) {
        s += a[i] - a[i - k];
        best = Math.max(best, s);
      }
      return String(best);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const k = rd.num();
      const a = rd.nums(n);
      let best = -1;
      for (let i = 0; i + k <= n; i++) best = Math.max(best, a.slice(i, i + k).reduce((x, y) => x + y, 0));
      return String(best);
    },
  },
  {
    slug: "shelf-position",
    title: "Shelf Position",
    difficulty: "Easy",
    tags: ["Binary Search", "Arrays"],
    statement: `A shelf holds n jars whose labels are distinct integers, sorted from smallest to largest. Slots are numbered from 0.

For each query label x, report the slot of the jar labelled x. If no jar has that label, report the slot where a new jar labelled x would have to go to keep the shelf sorted. In both cases this is the number of labels smaller than x.`,
    input: "The first line holds n and q. The second line holds the n labels in increasing order. The third line holds the q query labels.",
    output: "Print q lines, one answer per query.",
    constraints: ["1 ≤ n, q ≤ 1000", "−10^9 ≤ labels, queries ≤ 10^9"],
    samples: [
      { input: "5 4\n2 5 8 13 21\n8 1 14 30\n", explanation: "8 sits in slot 2. 1 would go first (slot 0). 14 belongs between 13 and 21 (slot 4). 30 goes after everything (slot 5)." },
      { input: "1 2\n7\n7 8\n", explanation: "7 is in slot 0, and 8 would go to slot 1." },
    ],
    edge: ["1 1\n0\n-1000000000\n", "1 1\n0\n1000000000\n", "3 3\n-5 0 5\n-5 0 5\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [30, 300], [600, 800]);
      const q = pickN(r, size, [1, 8], [30, 300], [600, 800]);
      const hi = size === "small" ? 30 : 1_000_000_000;
      const labels = r.distinct(n, -hi, hi).sort((x, y) => x - y);
      const qs = Array.from({ length: q }, () => (r.bool(0.5) ? r.pick(labels) : r.int(-hi, hi)));
      return `${n} ${q}\n${join(labels)}\n${join(qs)}\n`;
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
        let hi = n;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (a[mid] < x) lo = mid + 1;
          else hi = mid;
        }
        out.push(lo);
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
        .map((x) => a.filter((v) => v < x).length)
        .join("\n");
    },
  },
  {
    slug: "stepping-stones",
    title: "Stepping Stones",
    difficulty: "Easy",
    tags: ["Dynamic Programming"],
    statement: `Stones across a stream are numbered 0 to n. You stand on stone 0 and want to reach stone n. From stone i you may hop to stone i + 1 or to stone i + 2. Some stones are cracked and must not be stepped on; stones 0 and n are always safe.

Count the different hop sequences that take you from stone 0 to stone n. The number can be huge, so print it modulo 1 000 000 007.`,
    input: "The first line holds n and k, the number of cracked stones. The second line holds the k cracked stone numbers (it is empty when k = 0).",
    output: "Print the number of hop sequences modulo 1 000 000 007.",
    constraints: ["1 ≤ n ≤ 10^5", "0 ≤ k ≤ n − 1", "Cracked stones are distinct and lie between 1 and n − 1"],
    samples: [
      { input: "4 0\n\n", explanation: "The five sequences of hop lengths are 1+1+1+1, 1+1+2, 1+2+1, 2+1+1 and 2+2." },
      { input: "5 1\n3\n", explanation: "Stone 3 is cracked, so every route must hop 2 → 4. Stone 2 can be reached in 2 ways and 4 → 5 is forced: 0→1→2→4→5 and 0→2→4→5." },
    ],
    edge: ["1 0\n\n", "2 1\n1\n", "4 2\n2 3\n", "100000 0\n\n", "6 2\n1 4\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 10], [20, 200], [50000, 100000]);
      const k = n > 1 ? r.int(0, Math.min(n - 1, size === "small" ? 3 : size === "medium" ? Math.floor(n / 10) : 300)) : 0;
      const cracked = k ? r.distinct(k, 1, n - 1) : [];
      return `${n} ${k}\n${join(cracked)}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const k = rd.num();
      const bad = new Uint8Array(n + 1);
      for (let i = 0; i < k; i++) bad[rd.num()] = 1;
      const ways = new Array(n + 1).fill(0);
      ways[0] = 1;
      for (let i = 1; i <= n; i++) {
        if (bad[i]) continue;
        ways[i] = (ways[i - 1] + (i >= 2 ? ways[i - 2] : 0)) % MOD;
      }
      return String(ways[n]);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      if (n > 25) return "skip";
      const k = rd.num();
      const bad = new Set(rd.nums(k));
      const go = (i: number): number => (i === n ? 1 : i > n || bad.has(i) ? 0 : go(i + 1) + go(i + 2));
      return String(go(0) % MOD);
    },
  },
  {
    slug: "tallest-branch",
    title: "Tallest Branch",
    difficulty: "Easy",
    tags: ["Trees", "DFS / BFS"],
    statement: `A rooted tree has n nodes labelled 1 to n. For every node you are told its parent; the root's parent is written as 0.

The height of the tree is the number of nodes on the longest path that starts at the root and walks down to a leaf. Print it.

The tree may be one long chain, so a recursive walk can hit the default recursion limit in some languages. An iterative breadth-first walk avoids that.`,
    input: "The first line holds n. The second line holds p_1 … p_n, where p_i is the parent of node i (0 for the root).",
    output: "Print the height of the tree.",
    constraints: ["1 ≤ n ≤ 3000", "Exactly one p_i is 0, and the parents describe a single tree"],
    samples: [
      { input: "5\n0 1 1 3 4\n", explanation: "Node 1 is the root with children 2 and 3. The path 1 → 3 → 4 → 5 has 4 nodes." },
      { input: "1\n0\n", explanation: "A lone root has height 1." },
    ],
    edge: ["2\n2 0\n", `6\n0 1 1 1 1 1\n`, `3000\n0 ${Array.from({ length: 2999 }, (_, i) => i + 1).join(" ")}\n`],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 8], [30, 300], [1500, 2000]);
      const perm = r.shuffle(Array.from({ length: n }, (_, i) => i + 1));
      const par = new Array(n + 1).fill(0);
      const deep = r.bool(0.4);
      for (let k = 1; k < n; k++) par[perm[k]] = perm[deep ? r.int(Math.max(0, k - 3), k - 1) : r.int(0, k - 1)];
      return `${n}\n${join(par.slice(1))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const kids: number[][] = Array.from({ length: n + 1 }, () => []);
      let root = 0;
      for (let i = 1; i <= n; i++) {
        const p = rd.num();
        if (p === 0) root = i;
        else kids[p].push(i);
      }
      let level = [root];
      let h = 0;
      while (level.length) {
        h++;
        const nxt: number[] = [];
        for (const u of level) for (const v of kids[u]) nxt.push(v);
        level = nxt;
      }
      return String(h);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const p = [0, ...rd.nums(n)];
      let best = 0;
      for (let i = 1; i <= n; i++) {
        let d = 0;
        for (let c = i; c; c = p[c]) d++;
        best = Math.max(best, d);
      }
      return String(best);
    },
  },
  {
    slug: "melting-ice-blocks",
    title: "Melting Ice Blocks",
    difficulty: "Easy",
    tags: ["Heap"],
    statement: `An ice sculptor has n blocks of ice with integer weights. Over and over, she takes the two heaviest blocks and presses them together:

- if they weigh the same, both shatter and disappear;
- otherwise the lighter block shatters and the heavier one loses as much weight as the lighter block had.

She stops when at most one block is left. Print the weight of the last block, or 0 if nothing remains.`,
    input: "The first line holds n. The second line holds the n weights.",
    output: "Print the weight of the remaining block, or 0.",
    constraints: ["1 ≤ n ≤ 2000", "1 ≤ weight ≤ 10^6"],
    samples: [
      { input: "4\n7 2 5 1\n", explanation: "7 and 5 leave a block of 2. Then the two blocks of 2 shatter each other, and the block of 1 is left." },
      { input: "5\n6 3 9 2 4\n", explanation: "9 vs 6 leaves 3; 4 vs 3 leaves 1; 3 vs 2 leaves 1; 1 vs 1 leaves nothing, so print 0." },
    ],
    edge: ["1\n8\n", "2\n5 5\n", "2\n1 1000000\n", "3\n1 1 1\n"],
    gen: (r, size) => {
      const n = pickN(r, size, [1, 7], [20, 200], [1500, 2000]);
      return `${n}\n${join(r.ints(n, 1, size === "small" ? 12 : 1_000_000))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const h = new MinHeap<number>((a, b) => a > b);
      for (let i = 0; i < n; i++) h.push(rd.num());
      while (h.size > 1) {
        const a = h.pop()!;
        const b = h.pop()!;
        if (a !== b) h.push(a - b);
      }
      return String(h.size ? h.peek() : 0);
    },
    brute: (inp) => {
      const rd = reader(inp);
      const n = rd.num();
      const a = rd.nums(n);
      while (a.length > 1) {
        a.sort((x, y) => y - x);
        const [x, y] = a.splice(0, 2);
        if (x !== y) a.push(x - y);
      }
      return String(a[0] ?? 0);
    },
  },
  {
    slug: "prime-lanterns",
    title: "Prime Lanterns",
    difficulty: "Easy",
    tags: ["Math"],
    statement: `Posts along a festival street are numbered 1, 2, 3, and so on. A lantern hangs on every post whose number is prime.

For each query x, print how many lanterns hang on posts 1 to x. With many queries, testing each number separately is too slow. Precompute instead.`,
    input: "The first line holds q. The second line holds the q query values.",
    output: "Print q lines, one count per query.",
    constraints: ["1 ≤ q ≤ 1500", "1 ≤ x ≤ 10^6"],
    samples: [
      { input: "4\n1 10 2 30\n", explanation: "No prime is ≤ 1. The primes up to 10 are 2, 3, 5, 7. Up to 30 there are 10 primes." },
      { input: "1\n100\n", explanation: "There are 25 primes below 100." },
    ],
    edge: ["1\n1\n", "1\n1000000\n", "3\n2 3 4\n"],
    gen: (r, size) => {
      const q = pickN(r, size, [1, 6], [20, 200], [1000, 1500]);
      const hi = size === "small" ? 50 : 1_000_000;
      return `${q}\n${join(r.ints(q, 1, hi))}\n`;
    },
    solve: (inp) => {
      const rd = reader(inp);
      const q = rd.num();
      const xs = rd.nums(q);
      const N = Math.max(...xs);
      const comp = new Uint8Array(N + 1);
      const cnt = new Int32Array(N + 1);
      for (let i = 2; i <= N; i++) {
        if (!comp[i]) for (let j = i * i; j <= N; j += i) comp[j] = 1;
        cnt[i] = cnt[i - 1] + (comp[i] ? 0 : 1);
      }
      return xs.map((x) => cnt[x]).join("\n");
    },
    brute: (inp) => {
      const rd = reader(inp);
      const q = rd.num();
      const isP = (v: number) => {
        if (v < 2) return false;
        for (let d = 2; d * d <= v; d++) if (v % d === 0) return false;
        return true;
      };
      return rd
        .nums(q)
        .map((x) => (x > 2000 ? "skip" : String(Array.from({ length: x }, (_, i) => i + 1).filter(isP).length)))
        .join("\n");
    },
  },
];

