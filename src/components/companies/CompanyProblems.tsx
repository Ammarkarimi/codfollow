"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, Code2, ExternalLink } from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import { PageHeader, fmt } from "@/components/ui";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { useSheetProgress } from "@/hooks/useSheetProgress";
import {
  DIFFICULTY_ORDER,
  alsoAskedAt,
  countBy,
  filterCompanyProblems,
  gfgCompanyUrl,
  interviewLinks,
  leetcodeCompanyUrl,
  problemsLabel,
  sortCompanyProblems,
  type CompanyEntry,
  type CompanyProblem,
  type CompanySort,
} from "@/lib/companies";
import type { TrackedQuestion } from "@/lib/tracker";

const PAGE = 100;
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const editorHref = (p: CompanyProblem) => `/arena/scratch?u=${encodeURIComponent(p.url)}&t=${encodeURIComponent(p.title)}`;

export function CompanyProblems({
  company,
  problems,
  related,
  error,
}: {
  company: CompanyEntry;
  problems: CompanyProblem[];
  /** GFG company-tag name → directory entry, for "also asked at" chips. */
  related: Record<string, { slug: string; name: string }>;
  error?: string;
}) {
  const { done, toggle, hydrated } = useSheetProgress(`company-${company.slug}`);
  const [tracker] = useLocalStorage<TrackedQuestion[]>(STORAGE.tracker, []);
  const [sync, setSync] = useState(true);
  const [q, setQ] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [topic, setTopic] = useState("");
  const [sort, setSort] = useState<CompanySort>("submissions");
  const [hideSolved, setHideSolved] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  // Solved anywhere (another company list, a sheet, the tracker) counts as solved here too.
  const trackerSolved = useMemo(() => new Set(tracker.filter((t) => t.status === "solved").map((t) => t.id)), [tracker]);
  const isTrackerSolved = (p: CompanyProblem) => trackerSolved.has(`gfg:${p.id}`);

  const difficulties = useMemo(() => {
    const present = new Set(problems.map((p) => p.difficulty));
    return [...DIFFICULTY_ORDER.filter((d) => present.has(d)), ...[...present].filter((d) => !DIFFICULTY_ORDER.includes(d))];
  }, [problems]);
  const topics = useMemo(() => countBy(problems.flatMap((p) => p.topics)), [problems]);

  const list = useMemo(() => {
    const hide = hideSolved ? new Set(problems.filter((p) => done[p.url] || isTrackerSolved(p)).map((p) => p.url)) : undefined;
    return sortCompanyProblems(filterCompanyProblems(problems, { q, difficulty, topic, hide }), sort);
  }, [problems, q, difficulty, topic, sort, hideSolved, done, trackerSolved]); // eslint-disable-line react-hooks/exhaustive-deps

  const solved = hydrated ? problems.filter((p) => done[p.url]).length : 0;
  const byDifficulty = difficulties.map((d) => {
    const all = problems.filter((p) => p.difficulty === d);
    return { d, total: all.length, done: hydrated ? all.filter((p) => done[p.url]).length : 0 };
  });
  const links = interviewLinks(company.name);
  const filtered = !!(q || difficulty || topic || hideSolved);

  return (
    <div className="max-w-5xl">
      <Link href="/companies" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">
        <ArrowLeft size={12} aria-hidden /> All companies
      </Link>
      <PageHeader
        title={problems.length || error ? `${company.name} interview problems` : `${company.name} interview preparation`}
        sub={
          problems.length
            ? `${problemsLabel(problems.length)} tagged ${company.name} on GeeksforGeeks. Ticks are saved to your account and added to your revision queue.`
            : `Interview preparation links for ${company.name}.`
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-2">
        {company.gfgTags.length > 0 && (
          <a href={gfgCompanyUrl(company.gfgTags[0])} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink hover:underline">
            View on GeeksforGeeks <ExternalLink size={11} aria-hidden />
          </a>
        )}
        {company.lcSlug && company.lcCount ? (
          <a href={leetcodeCompanyUrl(company.lcSlug)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink hover:underline">
            LeetCode: {problemsLabel(company.lcCount)} (Premium) <ExternalLink size={11} aria-hidden />
          </a>
        ) : null}
        <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-ink-3">Read interview experiences:</span>
          <a href={links.leetcode} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink hover:underline">
            LeetCode Discuss <ExternalLink size={11} aria-hidden />
          </a>
          <a href={links.gfg} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink hover:underline">
            GeeksforGeeks <ExternalLink size={11} aria-hidden />
          </a>
        </span>
      </div>

      {error && <div className="card mb-4 p-4 text-sm text-[var(--critical-ink)]">{error}</div>}

      {problems.length === 0 ? (
        !error && (
          <div className="card p-8 text-center text-sm text-ink-2">
            GeeksforGeeks has no public problems tagged {company.name}.
            {company.lcSlug && company.lcCount ? (
              <>
                {" "}
                LeetCode tags {problemsLabel(company.lcCount)} with {company.name}, but that list needs LeetCode Premium:{" "}
                <a href={leetcodeCompanyUrl(company.lcSlug)} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
                  open it on LeetCode
                </a>
                .
              </>
            ) : null}
            <div className="mt-3">
              Meanwhile, practise by topic in the{" "}
              <Link href="/library" className="text-accent underline underline-offset-2">
                problem library
              </Link>
              .
            </div>
          </div>
        )
      ) : (
        <>
          <div className="card mb-4 p-4">
            <div className="mb-2 flex items-baseline text-sm">
              <span>Progress</span>
              <span className="ml-auto font-semibold tabular">{fmt(solved)}</span>
              <span className="text-xs text-ink-3 tabular">&nbsp;/ {fmt(problems.length)}</span>
            </div>
            <Meter value={solved} max={problems.length} label={`${company.name} progress`} />
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-2">
              {byDifficulty.map((x) => (
                <span key={x.d} className="tabular">
                  {x.d} <strong className="text-ink">{x.done}</strong>/{x.total}
                </span>
              ))}
              <label className="flex items-center gap-1.5 sm:ml-auto">
                <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} /> Add ticked problems to my revision queue
              </label>
            </div>
          </div>

          {/* Filters: one row, scoping the list below */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input className="input !w-56" type="search" placeholder="Search problems" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search problems" />
            <select className="input !w-auto" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">
              <option value="">Any difficulty</option>
              {difficulties.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <select className="input !w-auto max-w-56" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Topic">
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} ({t.count})
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-ink-2">
              <input type="checkbox" checked={hideSolved} onChange={(e) => setHideSolved(e.target.checked)} /> Hide solved
            </label>
            {filtered && (
              <button
                className="text-xs text-accent underline underline-offset-2"
                onClick={() => {
                  setQ("");
                  setDifficulty("");
                  setTopic("");
                  setHideSolved(false);
                }}
              >
                Clear filters
              </button>
            )}
            <select className="input !w-auto sm:ml-auto" value={sort} onChange={(e) => setSort(e.target.value as CompanySort)} aria-label="Sort">
              <option value="submissions">Most submitted</option>
              <option value="hardest">Lowest accuracy (hardest)</option>
              <option value="title">A–Z</option>
            </select>
          </div>

          <p className="mb-2 text-xs text-ink-2 tabular">
            {fmt(list.length)} {list.length === 1 ? "problem" : "problems"}
            {filtered ? ` of ${fmt(problems.length)}` : ""}
          </p>

          {list.length === 0 ? (
            <div className="card p-10 text-center text-sm text-ink-2">No problems match these filters.</div>
          ) : (
            <ul className="card divide-y divide-[var(--border)]">
              {list.slice(0, limit).map((p) => {
                const ticked = !!done[p.url];
                const elsewhere = !ticked && isTrackerSolved(p);
                const others = alsoAskedAt(p.companies, company, related);
                return (
                  <li key={p.id} className="px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--accent)]"
                        checked={ticked}
                        onChange={() => toggle({ url: p.url, title: p.title, difficulty: p.difficulty, tags: p.topics }, sync)}
                        aria-label={`Mark ${p.title} solved`}
                      />
                      <a href={p.url} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1.5 font-medium hover:underline ${ticked ? "text-ink-3 line-through" : ""}`}>
                        {p.title}
                        <ExternalLink size={11} className="text-ink-3" aria-hidden />
                      </a>
                      <span className="chip !py-0">{p.difficulty}</span>
                      {elsewhere && <span className="text-xs text-[var(--good-ink)]">Solved in your tracker</span>}
                      <span className="ml-auto flex items-center gap-3 text-xs text-ink-2 tabular">
                        <span title="Accuracy on GeeksforGeeks">{p.accuracy.toFixed(1)}% accuracy</span>
                        <span title={`${fmt(p.submissions)} submissions on GeeksforGeeks`}>{compact.format(p.submissions)} submissions</span>
                        <Link className="btn !px-2 !py-1" href={editorHref(p)} title="Open in editor" aria-label={`Open ${p.title} in the editor`}>
                          <Code2 size={13} aria-hidden />
                        </Link>
                      </span>
                    </div>
                    {(p.topics.length > 0 || others.length > 0) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-7 text-xs">
                        {p.topics.slice(0, 4).map((t) => (
                          <button key={t} className={`chip !py-0 ${topic === t ? "!border-accent !text-ink" : ""}`} onClick={() => setTopic(t)}>
                            {t}
                          </button>
                        ))}
                        {others.length > 0 && <span className="ml-2 mr-0.5 text-ink-3">Also asked at</span>}
                        {others.slice(0, 5).map((c) =>
                          c.slug ? (
                            <Link key={c.slug} href={`/companies/${c.slug}`} className="chip !py-0 hover:text-ink">
                              {c.name}
                            </Link>
                          ) : (
                            <span key={c.name} className="chip !py-0">
                              {c.name}
                            </span>
                          ),
                        )}
                        {others.length > 5 && (
                          <span className="text-ink-3" title={others.slice(5).map((c) => c.name).join(", ")}>
                            +{others.length - 5}
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {list.length > limit && (
            <div className="mt-4 text-center">
              <button className="btn" onClick={() => setLimit((n) => n + PAGE)}>
                Show {fmt(Math.min(PAGE, list.length - limit))} more
              </button>
            </div>
          )}
          <p className="mt-4 text-xs text-ink-3">Problem data from GeeksforGeeks&apos; public practice listing. CodFollow isn&apos;t affiliated with GeeksforGeeks or LeetCode.</p>
        </>
      )}
    </div>
  );
}
