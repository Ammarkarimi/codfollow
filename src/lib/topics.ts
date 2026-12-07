/**
 * Platforms name the same idea differently ("dp" on Codeforces, "Dynamic Programming" on LeetCode).
 * Map everything onto one vocabulary so topic analysis works across sites.
 */
const ALIASES: Record<string, string> = {
  array: "Arrays", arrays: "Arrays", matrix: "Matrix",
  string: "Strings", strings: "Strings", "string matching": "Strings", "string suffix structures": "Strings",
  "hash table": "Hashing", hashing: "Hashing", "hash function": "Hashing", "rolling hash": "Hashing", "hashmap and set": "Hashing",
  "dynamic programming": "Dynamic Programming", dp: "Dynamic Programming", memoization: "Dynamic Programming",
  greedy: "Greedy",
  math: "Math", "number theory": "Number Theory", combinatorics: "Combinatorics", probabilities: "Combinatorics",
  "probability and statistics": "Combinatorics", geometry: "Geometry",
  sorting: "Sorting", sortings: "Sorting",
  "binary search": "Binary Search",
  "two pointers": "Two Pointers", "sliding window": "Sliding Window",
  "prefix sum": "Prefix Sum",
  "depth-first search": "DFS / BFS", "breadth-first search": "DFS / BFS", "dfs and similar": "DFS / BFS",
  tree: "Trees", trees: "Trees", "binary tree": "Trees", "binary search tree": "Trees",
  graph: "Graphs", graphs: "Graphs", "shortest paths": "Graphs", "topological sort": "Graphs", "graph matchings": "Graphs",
  "union find": "Union Find", "union-find": "Union Find", dsu: "Union Find",
  "graph theory": "Graphs", "shortest path": "Graphs", enumeration: "Brute Force", quickselect: "Sorting",
  "counting sort": "Sorting", "bucket sort": "Sorting", "merge sort": "Sorting", "radix sort": "Sorting", counting: "Hashing",
  "bit manipulation": "Bit Manipulation", bitmasks: "Bit Manipulation", bitmask: "Bit Manipulation",
  stack: "Stack", "monotonic stack": "Stack",
  queue: "Queue", "monotonic queue": "Queue",
  "heap (priority queue)": "Heap", heap: "Heap",
  "linked list": "Linked List", "doubly-linked list": "Linked List",
  backtracking: "Backtracking", recursion: "Recursion", "brute force": "Brute Force",
  trie: "Trie",
  "segment tree": "Segment / Fenwick Tree", "binary indexed tree": "Segment / Fenwick Tree",
  "data structures": "Data Structures", design: "Design",
  simulation: "Implementation", implementation: "Implementation",
  "constructive algorithms": "Constructive", interactive: "Interactive", games: "Game Theory", "game theory": "Game Theory",
  "divide and conquer": "Divide and Conquer",
};

export function canonicalTopic(raw: string): string {
  const k = raw.trim().toLowerCase();
  if (ALIASES[k]) return ALIASES[k];
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Interview-core topics with a solved-count target that signals reasonable coverage. */
export const CORE_TOPICS: { topic: string; target: number }[] = [
  { topic: "Arrays", target: 50 },
  { topic: "Strings", target: 30 },
  { topic: "Hashing", target: 25 },
  { topic: "Two Pointers", target: 15 },
  { topic: "Sliding Window", target: 10 },
  { topic: "Binary Search", target: 20 },
  { topic: "Stack", target: 12 },
  { topic: "Linked List", target: 12 },
  { topic: "Trees", target: 30 },
  { topic: "DFS / BFS", target: 30 },
  { topic: "Graphs", target: 20 },
  { topic: "Heap", target: 12 },
  { topic: "Greedy", target: 25 },
  { topic: "Dynamic Programming", target: 40 },
  { topic: "Backtracking", target: 10 },
  { topic: "Bit Manipulation", target: 8 },
  { topic: "Math", target: 20 },
  { topic: "Trie", target: 5 },
];
