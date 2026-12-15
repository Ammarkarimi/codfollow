"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileUp, Layers, Search, Sparkles, Trash2, TrendingUp } from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import { fmt } from "@/components/ui";
import type { SheetSummary } from "@/data/sheets";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { parseSheetCsv, type Sheet } from "@/lib/tracker";

type Progress = Record<string, Record<string, boolean>>;

/** Category display order; anything else follows alphabetically. */
const CATEGORY_ORDER = ["CodFollow", "DSA sheets", "Interview prep", "Competitive programming"];
const CATEGORY_LABEL: Record<string, string> = { CodFollow: "Made by CodFollow" };
const A2OJ_PREFIX = "a2oj-ladder-";

/** "a2oj-ladder-1300-1399" → "1300–1399", "…-under-1300" → "< 1300", "…-2200-plus" → "2200+". */
function a2ojBand(id: string): { label: string; order: number } {
  const rest = id.slice(A2OJ_PREFIX.length);
  const under = /^under-(\d+)$/.exec(rest);
  if (under) return { label: `< ${under[1]}`, order: 0 };
  const plus = /^(\d+)-plus$/.exec(rest);
  if (plus) return { label: `${plus[1]}+`, order: Number(plus[1]) };
  const range = /^(\d+)-(\d+)$/.exec(rest);
  if (range) return { label: `${range[1]}–${range[2]}`, order: Number(range[1]) };
  return { label: rest, order: 1e6 };
}

const matchesQuery = (q: string, ...fields: (string | undefined)[]) => !q || fields.some((f) => f?.toLowerCase().includes(q));

function SheetCard({ s, done, onDelete }: { s: SheetSummary; done: number; onDelete?: () => void }) {
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-start gap-2">
        <Layers size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
        <Link href={`/sheets/${s.id}`} className="font-medium hover:underline">
          {s.title}
        </Link>
        {onDelete && (
          <button className="ml-auto text-ink-3 hover:text-ink" aria-label={`Delete ${s.title}`} onClick={onDelete}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {(s.author || s.sourceUrl) && (
        <p className="mt-1 text-xs text-ink-3">
          {s.author && <>by {s.author}</>}
          {s.author && s.sourceUrl && " · "}
          {s.sourceUrl && (
            <a href={s.sourceUrl} target="_blank" rel="noreferrer" className="hover:text-ink hover:underline" aria-label={`Original ${s.title} (opens in a new tab)`}>
              original ↗
            </a>
          )}
        </p>
      )}
      <p className="mt-1.5 flex-1 text-xs text-ink-2">{s.description}</p>
      <div className="mt-3 text-xs text-ink-2 tabular">
        {fmt(done)}/{fmt(s.total)} solved · {s.sections} {s.sections === 1 ? "section" : "sections"}
      </div>
      <div className="mt-1.5">
        <Meter value={done} max={s.total} label={`${s.title} progress`} />
      </div>
    </div>
  );
}

function LadderCard() {
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-center gap-2">
        <Sparkles size={16} className="text-accent" aria-hidden />
        <Link href="/sheets/ladder" className="font-medium hover:underline">
          Personal Codeforces ladder
        </Link>
      </div>
      <p className="mt-1.5 flex-1 text-xs text-ink-2">
        Problems you haven&apos;t solved, rated from your current rating up to +300, picked from the tags you&apos;ve practised least. Rebuilt live from your submissions.
      </p>
      <Link href="/sheets/ladder" className="btn mt-3 self-start">
        Open ladder
      </Link>
    </div>
  );
}

/** The eleven per-rating A2OJ ladders folded into one card with a band picker. */
function A2ojCard({ ladders, doneIn }: { ladders: SheetSummary[]; doneIn: (s: SheetSummary) => number }) {
  const bands = [...ladders].map((s) => ({ s, ...a2ojBand(s.id) })).sort((a, b) => a.order - b.order);
  const total = ladders.reduce((n, s) => n + s.total, 0);
  const done = ladders.reduce((n, s) => n + doneIn(s), 0);
  const author = ladders[0]?.author;
  return (
    <div className="card flex flex-col p-4 md:col-span-2">
      <div className="flex items-center gap-2">
        <TrendingUp size={16} className="text-accent" aria-hidden />
        <h3 className="font-medium">A2OJ rating ladders</h3>
      </div>
      {author && <p className="mt-1 text-xs text-ink-3">by {author}</p>}
      <p className="mt-1.5 text-xs text-ink-2">
        One 100-problem Codeforces ladder per rating band. Start with the band just above your current rating.
      </p>
      <nav aria-label="A2OJ ladders by rating" className="mt-3 flex flex-wrap gap-1.5">
        {bands.map(({ s, label }) => {
          const d = doneIn(s);
          return (
            <Link key={s.id} href={`/sheets/${s.id}`} className="chip hover:border-[var(--accent)] hover:text-ink" title={s.title}>
              <span className="font-medium text-ink tabular">{label}</span>
              <span className="tabular">
                {d}/{s.total}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-3 text-xs text-ink-2 tabular">
        {fmt(done)}/{fmt(total)} solved across {bands.length} ladders
      </div>
      <div className="mt-1.5">
        <Meter value={done} max={total} label="A2OJ ladders progress" />
      </div>
    </div>
  );
}

function ImportForm({ onCreate }: { onCreate: (sheet: Sheet) => void }) {
  const [title, setTitle] = useState("");
  const [csv, setCsv] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const importSheet = (text: string) => {
    const sheet = parseSheetCsv(text, title.trim());
    const n = sheet.sections.reduce((s, x) => s + x.problems.length, 0);
    if (!n) {
      setMsg("No problem URLs found. Use a CSV with a url column (optional: title, difficulty, section).");
      return;
    }
    onCreate(sheet);
    setMsg(`Created "${sheet.title}" with ${n} problems.`);
    setCsv("");
    setTitle("");
  };

  return (
    <div className="card mt-8 max-w-3xl p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <FileUp size={15} aria-hidden /> Import a sheet
      </h2>
      <p className="mt-1 text-xs text-ink-2">
        Paste CSV, or pick a .csv file exported from a spreadsheet. Needs a <code>url</code> column; <code>title</code>, <code>difficulty</code> and <code>section</code> are optional. A bare list of URLs also works.
      </p>
      <input className="input mt-3" placeholder="Sheet title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Sheet title" />
      <textarea
        className="input mt-2 min-h-32 font-mono text-xs"
        placeholder={"section,title,url,difficulty\nGraphs,Number of Islands,https://leetcode.com/problems/number-of-islands/,Medium"}
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
        aria-label="CSV"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => importSheet(csv)} disabled={!csv.trim()}>
          Create sheet
        </button>
        <label className="btn">
          Choose file
          <input
            type="file"
            accept=".csv,.tsv,text/csv,text/plain"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) importSheet(await f.text());
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {msg && (
        <p className="mt-2 text-xs text-ink-2" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}

export function SheetsBrowser({ summaries }: { summaries: SheetSummary[] }) {
  const [custom, setCustom, hydrated] = useLocalStorage<Sheet[]>(STORAGE.sheets, []);
  const [progress] = useLocalStorage<Progress>(STORAGE.sheetProgress, {});
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const doneIn = (s: SheetSummary) => (hydrated ? Math.min(s.total, Object.values(progress[s.id] ?? {}).filter(Boolean).length) : 0);

  const groups = useMemo(() => {
    const by = new Map<string, SheetSummary[]>();
    for (const s of summaries) {
      const c = s.category ?? "More sheets";
      by.set(c, [...(by.get(c) ?? []), s]);
    }
    const rank = (c: string) => (CATEGORY_ORDER.includes(c) ? CATEGORY_ORDER.indexOf(c) : CATEGORY_ORDER.length);
    return [...by.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
  }, [summaries]);

  const customSummaries: SheetSummary[] = custom.map((s) => ({
    id: s.id,
    title: s.title,
    description: s.description,
    total: s.sections.reduce((n, x) => n + x.problems.length, 0),
    sections: s.sections.length,
  }));

  // Filter first, then render: the "no matches" count is derived, never accumulated during render.
  const filteredGroups = groups.map(([category, list]) => {
    const visible = list.filter((s) => !s.id.startsWith(A2OJ_PREFIX) && matchesQuery(q, s.title, s.author, s.description, category));
    const ladders = list.filter((s) => s.id.startsWith(A2OJ_PREFIX));
    const showA2oj = ladders.length > 0 && (matchesQuery(q, "A2OJ rating ladders", category, ladders[0].author) || ladders.some((s) => matchesQuery(q, s.title)));
    const showLadder = category === "CodFollow" && matchesQuery(q, "Personal Codeforces ladder", category);
    const count = visible.length + (showA2oj ? 1 : 0) + (showLadder ? 1 : 0);
    return { category, visible, ladders, showA2oj, showLadder, count };
  });
  const visibleCustom = customSummaries.filter((s) => matchesQuery(q, s.title, "Your sheets"));
  const shown = filteredGroups.reduce((n, g) => n + g.count, 0) + visibleCustom.length;

  const rendered = filteredGroups.map(({ category, visible, ladders, showA2oj, showLadder, count }) => {
    if (!count) return null;
    return (
      <section key={category} aria-labelledby={`cat-${category}`}>
        <h2 id={`cat-${category}`} className="mb-3 flex items-baseline gap-2 text-sm font-semibold">
          {CATEGORY_LABEL[category] ?? category}
          <span className="text-xs font-normal text-ink-3 tabular">{count}</span>
        </h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((s) => (
            <SheetCard key={s.id} s={s} done={doneIn(s)} />
          ))}
          {showLadder && <LadderCard />}
          {showA2oj && <A2ojCard ladders={ladders} doneIn={doneIn} />}
        </div>
      </section>
    );
  });

  return (
    <div>
      <label className="relative mb-6 block max-w-md">
        <span className="sr-only">Search sheets</span>
        <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input className="input !pl-8" type="search" placeholder="Search sheets by name, author or topic" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      <div className="space-y-8">
        {rendered}
        {hydrated && visibleCustom.length > 0 && (
          <section aria-labelledby="cat-custom">
            <h2 id="cat-custom" className="mb-3 flex items-baseline gap-2 text-sm font-semibold">
              Your sheets <span className="text-xs font-normal text-ink-3 tabular">{visibleCustom.length}</span>
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleCustom.map((s) => (
                <SheetCard
                  key={s.id}
                  s={s}
                  done={doneIn(s)}
                  onDelete={() => confirm(`Delete "${s.title}"?`) && setCustom((l) => l.filter((x) => x.id !== s.id))}
                />
              ))}
            </div>
          </section>
        )}
        {shown === 0 && <p className="card p-6 text-center text-sm text-ink-2">No sheets match &ldquo;{query.trim()}&rdquo;.</p>}
      </div>

      <ImportForm onCreate={(sheet) => setCustom((list) => [...list, sheet])} />
    </div>
  );
}
