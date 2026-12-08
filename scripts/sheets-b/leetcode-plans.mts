// Builds LeetCode's own study plans (LeetCode 75, Top Interview 150, SQL 50, Top 100 Liked) from
// the public `studyPlanV2Detail` GraphQL query, keeping LeetCode's section names and order.
// Run: npx tsx scripts/sheets-b/leetcode-plans.mts
import { leetcodeGraphql } from "../../src/lib/platforms/leetcode";
import type { Sheet, SheetProblem } from "../../src/lib/tracker";
import { Report, flushLeetcodeCache, leetcodeProblem, makeSheet, writeSheet, type SheetMeta } from "./lib.mts";

interface PlanDetail {
  slug: string;
  name: string;
  planSubGroups: { name: string; questions: { titleSlug: string; title: string }[] }[];
}

const PLAN_QUERY = `query plan($slug: String!) {
  studyPlanV2Detail(planSlug: $slug) {
    slug
    name
    planSubGroups { name questions { titleSlug title } }
  }
}`;

const PLANS: { plan: string; expected: number; meta: SheetMeta }[] = [
  {
    plan: "leetcode-75",
    expected: 75,
    meta: {
      id: "leetcode-75",
      title: "LeetCode 75",
      description: "LeetCode's official 75-question plan covering the core interview patterns, from arrays and strings to DP and tries.",
      author: "LeetCode",
      sourceUrl: "https://leetcode.com/studyplan/leetcode-75/",
      category: "Interview prep",
    },
  },
  {
    plan: "top-interview-150",
    expected: 150,
    meta: {
      id: "top-interview-150",
      title: "Top Interview 150",
      description: "LeetCode's 150 classic interview questions, grouped into 23 topics for broad and thorough preparation.",
      author: "LeetCode",
      sourceUrl: "https://leetcode.com/studyplan/top-interview-150/",
      category: "Interview prep",
    },
  },
  {
    plan: "top-sql-50",
    expected: 50,
    meta: {
      id: "sql-50",
      title: "SQL 50",
      description: "LeetCode's 50 database questions that build from simple SELECTs to joins, aggregation, subqueries and string functions.",
      author: "LeetCode",
      sourceUrl: "https://leetcode.com/studyplan/top-sql-50/",
      category: "Interview prep",
    },
  },
  {
    plan: "top-100-liked",
    expected: 100,
    meta: {
      id: "top-100-liked",
      title: "Top 100 Liked",
      description: "The 100 most-liked LeetCode problems, a popular community favourite set, grouped by LeetCode's topics.",
      author: "LeetCode",
      sourceUrl: "https://leetcode.com/studyplan/top-100-liked/",
      category: "Interview prep",
    },
  },
];

const report = new Report();
for (const { plan, expected, meta } of PLANS) {
  console.log(`\n${meta.title}`);
  const res = await leetcodeGraphql<{ data?: { studyPlanV2Detail: PlanDetail | null }; errors?: { message: string }[] }>(
    PLAN_QUERY,
    { slug: plan },
  );
  const detail = res.data?.studyPlanV2Detail;
  if (!detail) {
    report.issue(`${meta.id}: study plan "${plan}" unavailable (${res.errors?.map((e) => e.message).join("; ") ?? "no data"})`);
    continue;
  }
  const sections: Sheet["sections"] = [];
  for (const group of detail.planSubGroups) {
    const problems: SheetProblem[] = [];
    for (const q of group.questions) {
      const p = await leetcodeProblem(q.titleSlug, report, `${meta.id} / ${group.name} / ${q.title}`);
      if (p) problems.push(p);
    }
    sections.push({ name: group.name, problems });
  }
  writeSheet(makeSheet(meta, sections, report), expected);
}
flushLeetcodeCache();
report.print();
