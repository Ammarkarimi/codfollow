// Validates every slug against LeetCode and writes src/data/core-sheet.json.
// Run: npx tsx scripts/build-sheet.mts
import { writeFileSync } from "node:fs";
import { fetchLeetcodeQuestion } from "../src/lib/platforms/leetcode";

const SECTIONS: [string, string[]][] = [
  ["Arrays & Hashing", ["two-sum", "contains-duplicate", "valid-anagram", "group-anagrams", "top-k-frequent-elements", "product-of-array-except-self", "longest-consecutive-sequence", "subarray-sum-equals-k", "encode-and-decode-strings", "majority-element"]],
  ["Two Pointers", ["valid-palindrome", "two-sum-ii-input-array-is-sorted", "3sum", "container-with-most-water", "trapping-rain-water", "move-zeroes", "sort-colors"]],
  ["Sliding Window", ["best-time-to-buy-and-sell-stock", "longest-substring-without-repeating-characters", "longest-repeating-character-replacement", "permutation-in-string", "minimum-window-substring", "sliding-window-maximum"]],
  ["Stack", ["valid-parentheses", "min-stack", "evaluate-reverse-polish-notation", "daily-temperatures", "car-fleet", "largest-rectangle-in-histogram"]],
  ["Binary Search", ["binary-search", "search-a-2d-matrix", "koko-eating-bananas", "find-minimum-in-rotated-sorted-array", "search-in-rotated-sorted-array", "time-based-key-value-store", "median-of-two-sorted-arrays"]],
  ["Linked List", ["reverse-linked-list", "merge-two-sorted-lists", "linked-list-cycle", "reorder-list", "remove-nth-node-from-end-of-list", "copy-list-with-random-pointer", "lru-cache", "merge-k-sorted-lists"]],
  ["Trees", ["invert-binary-tree", "maximum-depth-of-binary-tree", "diameter-of-binary-tree", "balanced-binary-tree", "same-tree", "subtree-of-another-tree", "lowest-common-ancestor-of-a-binary-search-tree", "binary-tree-level-order-traversal", "binary-tree-right-side-view", "validate-binary-search-tree", "kth-smallest-element-in-a-bst", "construct-binary-tree-from-preorder-and-inorder-traversal", "binary-tree-maximum-path-sum", "serialize-and-deserialize-binary-tree"]],
  ["Heap / Priority Queue", ["kth-largest-element-in-a-stream", "last-stone-weight", "k-closest-points-to-origin", "kth-largest-element-in-an-array", "task-scheduler", "find-median-from-data-stream"]],
  ["Backtracking", ["subsets", "combination-sum", "permutations", "subsets-ii", "word-search", "palindrome-partitioning", "n-queens"]],
  ["Tries", ["implement-trie-prefix-tree", "design-add-and-search-words-data-structure", "word-search-ii"]],
  ["Graphs", ["number-of-islands", "clone-graph", "max-area-of-island", "pacific-atlantic-water-flow", "surrounded-regions", "rotting-oranges", "course-schedule", "course-schedule-ii", "redundant-connection", "word-ladder", "network-delay-time", "cheapest-flights-within-k-stops", "min-cost-to-connect-all-points"]],
  ["1-D Dynamic Programming", ["climbing-stairs", "min-cost-climbing-stairs", "house-robber", "house-robber-ii", "longest-palindromic-substring", "decode-ways", "coin-change", "maximum-product-subarray", "word-break", "longest-increasing-subsequence", "partition-equal-subset-sum"]],
  ["2-D Dynamic Programming", ["unique-paths", "longest-common-subsequence", "best-time-to-buy-and-sell-stock-with-cooldown", "coin-change-ii", "target-sum", "edit-distance", "burst-balloons", "regular-expression-matching"]],
  ["Greedy & Intervals", ["maximum-subarray", "jump-game", "jump-game-ii", "gas-station", "merge-intervals", "insert-interval", "non-overlapping-intervals", "partition-labels"]],
  ["Bit Manipulation & Math", ["single-number", "number-of-1-bits", "counting-bits", "reverse-bits", "missing-number", "rotate-image", "spiral-matrix", "powx-n"]],
];

const out: { name: string; problems: { title: string; url: string; difficulty: string; platform: "leetcode"; tags: string[] }[] }[] = [];
const bad: string[] = [];
for (const [name, slugs] of SECTIONS) {
  const problems = [];
  for (const slug of slugs) {
    const q = await fetchLeetcodeQuestion(slug).catch(() => null);
    if (!q) {
      bad.push(slug);
      continue;
    }
    problems.push({ title: q.title, url: `https://leetcode.com/problems/${q.slug}/`, difficulty: q.difficulty, platform: "leetcode" as const, tags: q.tags.slice(0, 4) });
    await new Promise((r) => setTimeout(r, 120));
  }
  out.push({ name, problems });
}
const sheet = {
  id: "interview-core",
  title: "Interview Core",
  description: "Pattern-by-pattern path through the problems that come up most in coding interviews. Free, no paywall.",
  sections: out,
};
writeFileSync(new URL("../src/data/core-sheet.json", import.meta.url), JSON.stringify(sheet, null, 1) + "\n");
console.log("problems:", out.reduce((s, x) => s + x.problems.length, 0), "invalid:", bad);
