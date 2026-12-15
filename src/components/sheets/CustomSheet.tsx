"use client";

import Link from "next/link";
import { SheetView } from "@/components/SheetView";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import type { Sheet } from "@/lib/tracker";

/** A sheet imported from CSV: it exists only in this browser's localStorage. */
export function CustomSheet({ id }: { id: string }) {
  const [custom, , hydrated] = useLocalStorage<Sheet[]>(STORAGE.sheets, []);
  const sheet = custom.find((s) => s.id === id);
  if (!hydrated) return null;
  if (!sheet)
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <p className="text-sm font-medium text-ink-3">Sheet not found</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">We couldn&apos;t find that sheet</h1>
        <p className="mt-2 text-sm text-ink-2">
          It isn&apos;t one of the built-in sheets, and no sheet you imported has this link. It may have been deleted.
        </p>
        <Link href="/sheets" className="btn btn-primary mt-6">
          Browse all sheets
        </Link>
      </div>
    );
  return <SheetView sheet={sheet} />;
}
