"use client";

import Link from "next/link";
import { use } from "react";
import { SheetView } from "@/components/SheetView";
import coreSheet from "@/data/core-sheet.json";
import { STORAGE, useLocalStorage } from "@/hooks/useLocalStorage";
import type { Sheet } from "@/lib/tracker";

export default function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [custom, , hydrated] = useLocalStorage<Sheet[]>(STORAGE.sheets, []);
  const sheet = id === coreSheet.id ? (coreSheet as Sheet) : custom.find((s) => s.id === id);
  if (!sheet && !hydrated) return null;
  if (!sheet)
    return (
      <div className="py-20 text-center text-sm text-ink-2">
        Sheet not found in this browser. <Link href="/sheets" className="text-accent hover:underline">Back to sheets</Link>
      </div>
    );
  return <SheetView sheet={sheet} />;
}
