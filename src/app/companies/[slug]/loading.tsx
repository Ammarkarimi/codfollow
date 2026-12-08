export default function Loading() {
  return (
    <div className="max-w-5xl">
      <div className="mb-5 h-8 w-72 animate-pulse rounded-lg bg-surface-2" />
      <div className="card mb-4 h-24 animate-pulse bg-surface-2" />
      <div className="card p-10 text-center text-sm text-ink-2">Loading every public problem for this company…</div>
    </div>
  );
}
