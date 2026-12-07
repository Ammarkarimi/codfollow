"use client";

import Link from "next/link";
import { useState } from "react";
import { FileUp, Layers, Sparkles, Trash2 } from "lucide-react";
import { Meter } from "@/components/charts/Bars";
import { PageHeader } from "@/components/ui";
import coreSheet from "@/data/core-sheet.json";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { parseSheetCsv, type Sheet } from "@/lib/tracker";

function SheetCard({ sheet, done, onDelete }: { sheet: Sheet; done: number; onDelete?: () => void }) {
  const total = sheet.sections.reduce((s, x) => s + x.problems.length, 0);
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-start gap-2">
        <Layers size={16} className="mt-0.5 text-accent" aria-hidden />
        <Link href={`/sheets/${sheet.id}`} className="font-medium hover:underline">
          {sheet.title}
        </Link>
        {onDelete && (
          <button className="ml-auto text-ink-3 hover:text-ink" aria-label={`Delete ${sheet.title}`} onClick={onDelete}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
      <p className="mt-1 flex-1 text-xs text-ink-2">{sheet.description}</p>
      <div className="mt-3 text-xs text-ink-2 tabular">
        {done}/{total} solved · {sheet.sections.length} sections
      </div>
      <div className="mt-1.5">
        <Meter value={done} max={total} label={`${sheet.title} progress`} />
      </div>
    </div>
  );
}

export default function SheetsPage() {
  const [custom, setCustom] = useLocalStorage<Sheet[]>(STORAGE.sheets, []);
  const [progress] = useLocalStorage<Record<string, Record<string, boolean>>>(STORAGE.sheetProgress, {});
  const [title, setTitle] = useState("");
  const [csv, setCsv] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const doneIn = (id: string) => Object.values(progress[id] ?? {}).filter(Boolean).length;

  const importSheet = (text: string) => {
    const sheet = parseSheetCsv(text, title.trim());
    const n = sheet.sections.reduce((s, x) => s + x.problems.length, 0);
    if (!n) {
      setMsg("No problem URLs found. Use a CSV with a url column (optional: title, difficulty, section).");
      return;
    }
    setCustom((list) => [...list, sheet]);
    setMsg(`Created "${sheet.title}" with ${n} problems.`);
    setCsv("");
    setTitle("");
  };

  return (
    <div>
      <PageHeader title="Sheets & practice ladder" sub="Curated paths, a ladder built from your own Codeforces history, and any sheet you import. Every sheet is free." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SheetCard sheet={coreSheet as Sheet} done={doneIn(coreSheet.id)} />
        <div className="card flex flex-col p-4">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-accent" aria-hidden />
            <Link href="/sheets/ladder" className="font-medium hover:underline">
              Personal Codeforces ladder
            </Link>
          </div>
          <p className="mt-1 flex-1 text-xs text-ink-2">
            Problems you haven&apos;t solved, rated from your current rating up to +300, picked from the tags you&apos;ve practised least. Rebuilt live from your submissions.
          </p>
          <Link href="/sheets/ladder" className="btn mt-3 self-start">
            Open ladder
          </Link>
        </div>
        {custom.map((s) => (
          <SheetCard key={s.id} sheet={s} done={doneIn(s.id)} onDelete={() => confirm(`Delete "${s.title}"?`) && setCustom((l) => l.filter((x) => x.id !== s.id))} />
        ))}
      </div>

      <div className="card mt-6 max-w-3xl p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <FileUp size={15} aria-hidden /> Import a sheet
        </h2>
        <p className="mt-1 text-xs text-ink-2">
          Paste CSV, or pick a .csv file exported from a spreadsheet. Needs a <code>url</code> column; <code>title</code>, <code>difficulty</code> and <code>section</code> are optional. A bare list of URLs also works.
        </p>
        <input className="input mt-3" placeholder="Sheet title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea
          className="input mt-2 min-h-32 font-mono text-xs"
          placeholder={"section,title,url,difficulty\nGraphs,Number of Islands,https://leetcode.com/problems/number-of-islands/,Medium"}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => importSheet(csv)} disabled={!csv.trim()}>
            Create sheet
          </button>
          <label className="btn">
            Choose file
            <input type="file" accept=".csv,.tsv,text/csv,text/plain" hidden onChange={async (e) => e.target.files?.[0] && importSheet(await e.target.files[0].text())} />
          </label>
        </div>
        {msg && <p className="mt-2 text-xs text-ink-2">{msg}</p>}
      </div>
    </div>
  );
}
