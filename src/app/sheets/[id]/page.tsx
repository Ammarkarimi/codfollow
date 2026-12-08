import type { Metadata } from "next";
import { SheetView } from "@/components/SheetView";
import { CustomSheet } from "@/components/sheets/CustomSheet";
import { ALL_SHEETS, getSheet } from "@/data/sheets";

interface Props {
  params: Promise<{ id: string }>;
}

/** Built-in sheets are prerendered; any other id is a CSV-imported sheet that lives in localStorage. */
export function generateStaticParams() {
  return ALL_SHEETS.map((s) => ({ id: s.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const sheet = getSheet(id);
  if (!sheet) return { title: "Imported sheet", robots: { index: false } };
  return {
    title: sheet.title,
    description: sheet.author ? `${sheet.description} Curated by ${sheet.author}; track your progress on CodFollow.` : sheet.description,
  };
}

export default async function SheetPage({ params }: Props) {
  const { id } = await params;
  const sheet = getSheet(id);
  // Only this one sheet crosses to the client, never the whole registry.
  return sheet ? <SheetView sheet={sheet} /> : <CustomSheet id={id} />;
}
