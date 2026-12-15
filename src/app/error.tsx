"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

/** Catches runtime errors in any page below the root layout, so the app shell and navigation stay usable. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center py-24 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-surface-2 text-[var(--critical-ink)]">
        <AlertTriangle size={22} aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-2">
        This page hit an unexpected error. Your progress is saved; try again, or head back to Today.
      </p>
      {digest && <p className="mt-2 font-mono text-xs text-ink-3">Reference: {digest}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary" onClick={() => retry()}>
          <RotateCcw size={14} aria-hidden /> Try again
        </button>
        <Link href="/today" className="btn">
          Go to Today
        </Link>
      </div>
    </div>
  );
}
