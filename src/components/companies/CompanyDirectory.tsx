"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Building2, ExternalLink } from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import { PageHeader, fmt } from "@/components/ui";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { leetcodeCompanyUrl, problemsLabel, searchDirectory, type CompanyEntry, type Directory } from "@/lib/companies";

type Sort = "public" | "leetcode" | "name" | "progress";
const PAGE = 60;

export const companySheetId = (slug: string) => `company-${slug}`;

function CompanyCard({ c, done }: { c: CompanyEntry; done: number }) {
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-start gap-2">
        <Building2 size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
        <Link href={`/companies/${c.slug}`} className="font-medium hover:underline">
          {c.name}
        </Link>
      </div>
      <p className="mt-1 flex-1 text-xs text-ink-2">
        {c.gfgCount > 0 ? `${fmt(c.gfgCount)} public ${c.gfgCount === 1 ? "problem" : "problems"}` : "No public problem list"}
        {c.aliases.length > 0 && <span className="text-ink-3"> · also {c.aliases.slice(0, 2).join(", ")}</span>}
      </p>
      {c.lcSlug && c.lcCount ? (
        <a
          href={leetcodeCompanyUrl(c.lcSlug)}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-flex items-center gap-1 self-start text-xs text-ink-2 hover:text-ink hover:underline"
        >
          LeetCode: {problemsLabel(c.lcCount)} (Premium) <ExternalLink size={11} aria-hidden />
        </a>
      ) : null}
      {c.gfgCount > 0 && (
        <div className="mt-3">
          <div className="mb-1 text-xs text-ink-2 tabular">
            {fmt(done)} / {fmt(c.gfgCount)} solved
          </div>
          <Meter value={done} max={c.gfgCount} label={`${c.name} progress`} />
        </div>
      )}
    </div>
  );
}

export function CompanyDirectory({ companies, failed }: Directory) {
  const [progress, , hydrated] = useLocalStorage<Record<string, Record<string, boolean>>>(STORAGE.sheetProgress, {});
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("public");
  const [includeLcOnly, setIncludeLcOnly] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const doneFor = (slug: string) => (hydrated ? Object.values(progress[companySheetId(slug)] ?? {}).filter(Boolean).length : 0);
  const withLists = companies.filter((c) => c.gfgCount > 0).length;

  const list = useMemo(() => {
    // Search always covers every company; the toggle only shapes the unfiltered view.
    const base = q.trim() ? searchDirectory(companies, q) : includeLcOnly ? companies : companies.filter((c) => c.gfgCount > 0);
    const done = (slug: string) => Object.values(progress[companySheetId(slug)] ?? {}).filter(Boolean).length;
    const out = [...base];
    if (sort === "leetcode") out.sort((a, b) => (b.lcCount ?? 0) - (a.lcCount ?? 0) || b.gfgCount - a.gfgCount);
    else if (sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "progress") out.sort((a, b) => done(b.slug) - done(a.slug) || b.gfgCount - a.gfgCount);
    return out;
  }, [companies, q, includeLcOnly, sort, progress]);

  const shown = showAll ? list : list.slice(0, PAGE);

  return (
    <div>
      <PageHeader
        title="Company-wise problems"
        sub="Public interview problems from GeeksforGeeks, grouped by company, with LeetCode's company tags linked out. Tick problems as you solve them; progress is saved to your account."
      />

      {/* Filters: one row, scoping the grid below */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input !w-64" type="search" placeholder="Search companies" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search companies" />
        <label className="flex items-center gap-1.5 text-xs text-ink-2">
          <input type="checkbox" checked={includeLcOnly} onChange={(e) => setIncludeLcOnly(e.target.checked)} /> Show LeetCode-only companies
        </label>
        <span className="text-xs text-ink-3 tabular">
          {fmt(withLists)} with public lists · {fmt(companies.length)} in total
        </span>
        <select className="input !w-auto sm:ml-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="public">Most public problems</option>
          <option value="leetcode">Most LeetCode-tagged</option>
          <option value="progress">My progress</option>
          <option value="name">A–Z</option>
        </select>
      </div>

      {failed.length > 0 && (
        <p className="mb-3 text-xs text-ink-2">
          Couldn&apos;t reach {failed.map((f) => (f === "gfg" ? "GeeksforGeeks" : "LeetCode")).join(" or ")} just now, so some counts are missing. They come back on the next refresh.
        </p>
      )}

      {list.length === 0 ? (
        <div className="card p-10 text-center text-sm text-ink-2">No company matches &ldquo;{q}&rdquo;.</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map((c) => (
            <CompanyCard key={c.slug} c={c} done={doneFor(c.slug)} />
          ))}
        </div>
      )}
      {list.length > PAGE && (
        <div className="mt-4 text-center">
          <button className="btn" onClick={() => setShowAll((s) => !s)}>
            {showAll ? "Show fewer" : `Show all ${fmt(list.length)}`}
          </button>
        </div>
      )}
    </div>
  );
}
