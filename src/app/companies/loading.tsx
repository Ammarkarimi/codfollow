import { PageHeader } from "@/components/ui";

export default function Loading() {
  return (
    <div>
      <PageHeader title="Company-wise problems" sub="Loading companies from GeeksforGeeks and LeetCode…" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="card h-32 animate-pulse bg-surface-2" />
        ))}
      </div>
    </div>
  );
}
