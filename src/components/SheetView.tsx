"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useSheetProgress } from "@/hooks/useSheetProgress";
import type { Sheet } from "@/lib/tracker";
import { Meter } from "./charts/Bars";
import { PageHeader } from "./ui";

export function SheetView({ sheet }: { sheet: Sheet }) {
  const { done, toggle, hydrated } = useSheetProgress(sheet.id);
  const [sync, setSync] = useState(true);
  const [hideDone, setHideDone] = useState(false);
  const [difficulty, setDifficulty] = useState("");
  const total = sheet.sections.reduce((s, x) => s + x.problems.length, 0);
  const solved = sheet.sections.reduce((s, x) => s + x.problems.filter((p) => done[p.url]).length, 0);

  return (
    <div className="max-w-4xl">
      <Link href="/sheets" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-2 hover:text-ink">
        <ArrowLeft size={12} aria-hidden /> All sheets
      </Link>
      <PageHeader title={sheet.title} sub={sheet.description} />
      <div className="card mb-4 p-4">
        <div className="mb-2 flex items-baseline text-sm">
          <span>Progress</span>
          <span className="ml-auto font-semibold tabular">{hydrated ? solved : 0}</span>
          <span className="text-xs text-ink-3 tabular">&nbsp;/ {total}</span>
        </div>
        <Meter value={hydrated ? solved : 0} max={total} label="Sheet progress" />
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-2">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} /> Add ticked problems to my revision queue
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Hide solved
          </label>
          <select className="input ml-auto !w-auto !py-1" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">
            <option value="">Any difficulty</option>
            <option>Easy</option>
            <option>Medium</option>
            <option>Hard</option>
          </select>
        </div>
      </div>
      <div className="space-y-4">
        {sheet.sections.map((sec) => {
          const secDone = sec.problems.filter((p) => done[p.url]).length;
          const list = sec.problems.filter((p) => (!hideDone || !done[p.url]) && (!difficulty || p.difficulty === difficulty));
          if (!list.length) return null;
          return (
            <section key={sec.name} className="card">
              <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                <h2 className="text-sm font-semibold">{sec.name}</h2>
                <span className="ml-auto text-xs text-ink-2 tabular">
                  {secDone}/{sec.problems.length}
                </span>
                <div className="w-24">
                  <Meter value={secDone} max={sec.problems.length} label={`${sec.name} progress`} />
                </div>
              </div>
              <ul className="divide-y divide-[var(--border)]">
                {list.map((p) => (
                  <li key={p.url} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--accent)]"
                      checked={!!done[p.url]}
                      onChange={() => toggle(p, sync)}
                      aria-label={`Mark ${p.title} solved`}
                    />
                    <a href={p.url} target="_blank" rel="noreferrer" className={`hover:underline ${done[p.url] ? "text-ink-3 line-through" : ""}`}>
                      {p.title}
                    </a>
                    <ExternalLink size={12} className="text-ink-3" aria-hidden />
                    {p.difficulty && <span className="chip ml-auto !py-0">{p.difficulty}</span>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
