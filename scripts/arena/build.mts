/**
 * Build the arena data files from the problem definitions:
 *   src/data/arena/problems.json  full problems (statement, samples, hidden tests with expected output)
 *   src/data/arena/summary.json   light catalogue (slug, title, difficulty, tags) for src/lib/arena/catalog.ts
 *
 *   npx tsx scripts/arena/build.mts
 *
 * Reference solutions run here only; they never ship to the browser.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_PLAN, hashSeed, Rng } from "./lib";
import { ALL_PROBLEMS } from "./problems/index";

const root = path.resolve(import.meta.dirname, "../..");
const norm = (s: string) => s.replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n+$/, "");

const problems = ALL_PROBLEMS.map((p) => {
  const samples = p.samples.map((s) => ({ input: s.input, output: norm(p.solve(s.input)), explanation: s.explanation }));
  const rng = new Rng(hashSeed(p.slug));
  const inputs = [...p.edge, ...(p.plan ?? DEFAULT_PLAN).map((size) => p.gen(rng, size))];
  const seen = new Set(samples.map((s) => s.input));
  const tests: { input: string; output: string }[] = [];
  for (const input of inputs) {
    if (seen.has(input)) continue;
    seen.add(input);
    tests.push({ input, output: norm(p.solve(input)) });
  }
  return {
    slug: p.slug,
    title: p.title,
    difficulty: p.difficulty,
    tags: p.tags,
    timeLimitMs: p.timeLimitMs ?? 2000,
    statement: p.statement,
    input: p.input,
    output: p.output,
    constraints: p.constraints,
    samples,
    tests,
  };
});

const summary = problems.map(({ slug, title, difficulty, tags }) => ({ slug, title, difficulty, tags }));
const full = JSON.stringify(problems);
writeFileSync(path.join(root, "src/data/arena/problems.json"), full + "\n");
writeFileSync(path.join(root, "src/data/arena/summary.json"), JSON.stringify(summary, null, 1) + "\n");

const by = (k: string) => problems.filter((p) => p.difficulty === k).length;
console.log(`${problems.length} problems (Easy ${by("Easy")}, Medium ${by("Medium")}, Hard ${by("Hard")}), ${problems.reduce((s, p) => s + p.tests.length, 0)} hidden tests`);
console.log(`problems.json ${(full.length / 1024).toFixed(0)} KB`);
for (const p of problems) {
  const size = JSON.stringify(p).length;
  if (size > 80_000) console.log(`  large: ${p.slug} ${(size / 1024).toFixed(0)} KB`);
}
