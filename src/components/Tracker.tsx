"use client";

import { useMemo, useRef, useState } from "react";
import { Brain, Download, ExternalLink, NotebookPen, Plus, Trash2, Upload } from "lucide-react";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import { recordActivity } from "@/lib/activity";
import { PLATFORM_BY_ID } from "@/lib/platforms/meta";
import { initialSrs, isDue, review, type Grade } from "@/lib/srs";
import { newQuestion, type QStatus, type TrackedQuestion } from "@/lib/tracker";
import { PlatformDot } from "./PlatformDot";
import { PageHeader } from "./ui";

const GRADES: { g: Grade; label: string; hint: string }[] = [
  { g: 0, label: "Forgot", hint: "couldn't solve it" },
  { g: 1, label: "Hard", hint: "solved, with struggle" },
  { g: 2, label: "Good", hint: "solved cleanly" },
  { g: 3, label: "Easy", hint: "instant" },
];

const today = () => new Date().toISOString().slice(0, 10);

function DifficultyChip({ d }: { d?: string }) {
  if (!d) return null;
  return <span className="chip !py-0">{d}</span>;
}

function QTitle({ q }: { q: TrackedQuestion }) {
  return (
    <a href={q.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium hover:underline">
      {q.platform !== "other" && <PlatformDot id={q.platform} />}
      {q.title}
      <ExternalLink size={12} className="text-ink-3" aria-hidden />
    </a>
  );
}

export function Tracker() {
  const [items, setItems, hydrated] = useLocalStorage<TrackedQuestion[]>(STORAGE.tracker, []);
  const [input, setInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<"due" | "all">("due");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<QStatus | "any">("any");
  const [tag, setTag] = useState("");
  const [openNotes, setOpenNotes] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const due = useMemo(() => items.filter((q) => q.srs && isDue(q.srs, today())).sort((a, b) => a.srs!.due.localeCompare(b.srs!.due)), [items]);
  const allTags = useMemo(() => [...new Set(items.flatMap((q) => q.tags))].sort(), [items]);
  const filtered = useMemo(() => {
    const s = search.toLowerCase();
    return items
      .filter((q) => (status === "any" || q.status === status) && (!tag || q.tags.includes(tag)) && (!s || q.title.toLowerCase().includes(s) || q.notes.toLowerCase().includes(s)))
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }, [items, search, status, tag]);
  // Captured once per visit: render must stay pure, and "due this week" doesn't need live ticking.
  const [loadedAt] = useState(() => Date.now());
  const upcoming = useMemo(() => {
    const in7 = new Date(loadedAt + 7 * 86400_000).toISOString().slice(0, 10);
    return items.filter((q) => q.srs && q.srs.due > today() && q.srs.due <= in7).length;
  }, [items, loadedAt]);

  const update = (id: string, patch: Partial<TrackedQuestion> | ((q: TrackedQuestion) => Partial<TrackedQuestion>)) =>
    setItems((list) => list.map((q) => (q.id === id ? { ...q, ...(typeof patch === "function" ? patch(q) : patch) } : q)));

  const add = async () => {
    const urls = input.split(/[\s,]+/).filter((u) => /^https?:\/\//.test(u));
    if (!urls.length) {
      setMsg("Paste one or more problem URLs (LeetCode, Codeforces, AtCoder, CodeChef, GFG, HackerRank…).");
      return;
    }
    setAdding(true);
    setMsg(null);
    const existing = new Set(items.map((q) => q.id));
    const added: TrackedQuestion[] = [];
    for (const url of urls) {
      const meta = await fetch(`/api/question?url=${encodeURIComponent(url)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const q = newQuestion(url, meta ?? {});
      if (q && !existing.has(q.id)) {
        added.push(q);
        existing.add(q.id);
      }
    }
    setItems((list) => [...added, ...list]);
    for (const q of added) recordActivity({ kind: "tracker_add", ref: q.url, title: q.title });
    setAdding(false);
    setInput("");
    setMsg(added.length ? `Added ${added.length} question${added.length > 1 ? "s" : ""}.` : "Those are already in your tracker.");
    setTab("all");
  };

  const setQStatus = (q: TrackedQuestion, s: QStatus) =>
    update(q.id, {
      status: s,
      solvedAt: s === "solved" ? q.solvedAt ?? new Date().toISOString() : q.solvedAt,
      // Solving (or flagging to revisit) puts a problem on the spaced-repetition schedule.
      srs: s === "todo" ? undefined : q.srs ?? initialSrs(),
    });

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), questions: items }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `codfollow-tracker-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      const incoming: TrackedQuestion[] = Array.isArray(data) ? data : data.questions;
      if (!Array.isArray(incoming)) throw new Error();
      const valid = incoming.filter((q) => q && typeof q.id === "string" && typeof q.url === "string" && typeof q.title === "string");
      setItems((list) => {
        const map = new Map(list.map((q) => [q.id, q]));
        for (const q of valid) map.set(q.id, { ...q, tags: Array.isArray(q.tags) ? q.tags : [], notes: q.notes ?? "" });
        return [...map.values()];
      });
      setMsg(`Imported ${valid.length} questions.`);
    } catch {
      setMsg("That file isn't a CodFollow export.");
    }
  };

  if (!hydrated) return null;

  return (
    <div>
      <PageHeader title="Revision tracker" sub="Every question you track comes back for review just before you'd forget it (spaced repetition). Saved to your account; export any time.">
        <button className="btn" onClick={exportJson} disabled={!items.length}>
          <Download size={14} aria-hidden /> Export
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          <Upload size={14} aria-hidden /> Import
        </button>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
      </PageHeader>

      <div className="card mb-4 p-4">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            className="input"
            placeholder="Paste problem URLs, e.g. https://leetcode.com/problems/two-sum/"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Problem URLs"
          />
          <button className="btn btn-primary shrink-0" disabled={adding}>
            <Plus size={14} aria-hidden /> {adding ? "Adding…" : "Add"}
          </button>
        </form>
        {msg && <p className="mt-2 text-xs text-ink-2">{msg}</p>}
      </div>

      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="card p-3.5">
          <div className="text-xs text-ink-2">Due today</div>
          <div className="text-2xl font-semibold">{due.length}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-ink-2">Due this week</div>
          <div className="text-2xl font-semibold">{upcoming}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-ink-2">Tracked</div>
          <div className="text-2xl font-semibold">{items.length}</div>
        </div>
      </div>

      <div className="mb-3 flex gap-1.5" role="tablist">
        <button role="tab" aria-selected={tab === "due"} className={`chip !py-1 ${tab === "due" ? "!border-accent !bg-accent-soft !text-ink" : ""}`} onClick={() => setTab("due")}>
          <Brain size={13} aria-hidden /> Review queue ({due.length})
        </button>
        <button role="tab" aria-selected={tab === "all"} className={`chip !py-1 ${tab === "all" ? "!border-accent !bg-accent-soft !text-ink" : ""}`} onClick={() => setTab("all")}>
          All questions ({items.length})
        </button>
      </div>

      {tab === "due" ? (
        due.length === 0 ? (
          <div className="card p-10 text-center text-sm text-ink-2">
            Nothing due. {items.length ? "Come back tomorrow, or mark more questions solved." : "Add questions above, or tick problems in a sheet, and they'll show up here for review."}
          </div>
        ) : (
          <ul className="space-y-3">
            {due.map((q) => (
              <li key={q.id} className="card p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <QTitle q={q} />
                  <DifficultyChip d={q.difficulty} />
                  <span className="ml-auto text-xs text-ink-3">
                    reviewed {q.srs!.reps}× · due {q.srs!.due}
                  </span>
                </div>
                {q.notes && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-surface-2 p-2.5 text-xs text-ink-2">{q.notes}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-ink-2">Re-solve it, then rate:</span>
                  {GRADES.map(({ g, label, hint }) => (
                    <button key={g} className="btn !py-1 text-xs" title={hint} onClick={() => {
                        update(q.id, (cur) => ({ srs: review(cur.srs!, g), status: g === 0 ? "revisit" : "solved" }));
                        recordActivity({ kind: "review", ref: q.url, title: q.title, meta: { grade: g } });
                      }}>
                      {label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <input className="input !w-56" placeholder="Search titles and notes" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
            <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value as QStatus | "any")} aria-label="Status">
              <option value="any">Any status</option>
              <option value="todo">To do</option>
              <option value="solved">Solved</option>
              <option value="revisit">Revisit</option>
            </select>
            <select className="input !w-auto" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag">
              <option value="">All tags</option>
              {allTags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          {filtered.length === 0 ? (
            <div className="card p-10 text-center text-sm text-ink-2">No questions match.</div>
          ) : (
            <ul className="card divide-y divide-[var(--border)]">
              {filtered.map((q) => (
                <li key={q.id} className="p-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <select
                      className="input !w-auto !py-1 text-xs"
                      value={q.status}
                      onChange={(e) => setQStatus(q, e.target.value as QStatus)}
                      aria-label={`Status of ${q.title}`}
                    >
                      <option value="todo">To do</option>
                      <option value="solved">Solved</option>
                      <option value="revisit">Revisit</option>
                    </select>
                    <QTitle q={q} />
                    <DifficultyChip d={q.difficulty} />
                    {q.tags.slice(0, 3).map((t) => (
                      <button key={t} className="chip !py-0" onClick={() => setTag(t)}>
                        {t}
                      </button>
                    ))}
                    <span className="ml-auto flex items-center gap-1">
                      {q.srs && <span className="mr-1 text-xs text-ink-3">next review {q.srs.due}</span>}
                      <button className="btn !px-2 !py-1" onClick={() => setOpenNotes(openNotes === q.id ? null : q.id)} aria-label="Notes" title="Notes">
                        <NotebookPen size={13} className={q.notes ? "text-accent" : ""} />
                      </button>
                      <button
                        className="btn !px-2 !py-1"
                        aria-label={`Delete ${q.title}`}
                        title="Delete"
                        onClick={() => confirm(`Remove "${q.title}" from your tracker?`) && setItems((l) => l.filter((x) => x.id !== q.id))}
                      >
                        <Trash2 size={13} />
                      </button>
                    </span>
                  </div>
                  {openNotes === q.id && (
                    <div className="mt-2 space-y-2">
                      <textarea
                        className="input min-h-28 font-mono text-xs"
                        placeholder="Approach, edge cases, complexity, the trick you'll forget…"
                        value={q.notes}
                        onChange={(e) => update(q.id, { notes: e.target.value })}
                      />
                      <input
                        className="input text-xs"
                        placeholder="Tags, comma separated"
                        defaultValue={q.tags.join(", ")}
                        onBlur={(e) => update(q.id, { tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-ink-3">
            Supported: {["leetcode", "codeforces", "atcoder", "codechef", "gfg", "hackerrank"].map((p) => PLATFORM_BY_ID[p as keyof typeof PLATFORM_BY_ID].name).join(", ")}, plus any other link.
          </p>
        </>
      )}
    </div>
  );
}
