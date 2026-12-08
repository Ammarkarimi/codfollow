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
      <div className="py-20 text-center text-sm text-ink-2">
        Sheet not found in this browser.{" "}
        <Link href="/sheets" className="text-accent hover:underline">
          Back to sheets
        </Link>
      </div>
    );
  return <SheetView sheet={sheet} />;
}
