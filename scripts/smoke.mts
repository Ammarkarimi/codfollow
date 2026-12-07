// Live check of every adapter: npx tsx scripts/smoke.mts
import { aggregate } from "../src/lib/aggregate";
import { fetchAll } from "../src/lib/platforms";

const handles = {
  leetcode: process.argv[2] ?? "lee215",
  codeforces: "jiangly",
  atcoder: "tourist",
  codechef: "gennady.korotkevich",
  gfg: "imsushant12",
  hackerrank: "shashank21j",
  github: "torvalds",
};

const t = Date.now();
const stats = await fetchAll(handles);
for (const s of stats)
  console.log(s.platform.padEnd(11), s.ok ? "ok " : "ERR", s.error ?? "", "solved", s.solved, "rating", s.rating?.current, s.rating?.title, "contests", s.contests.length, "days", Object.keys(s.calendar).length, "topics", Object.keys(s.topics).length);
const a = aggregate(stats);
console.log({ total: a.totalSolved, diff: a.difficulty, streaks: a.streaks, score: a.score.total, parts: a.score.parts.map((p) => `${p.key}:${p.value}`) });
console.log(a.topics.slice(0, 12));
console.log(a.insights);
console.log("took", Date.now() - t, "ms");
