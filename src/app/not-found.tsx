import type { Metadata } from "next";
import Link from "next/link";
import { Compass } from "lucide-react";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-24 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-accent-soft text-accent">
        <Compass size={22} aria-hidden />
      </span>
      <p className="mt-5 text-sm font-medium text-ink-3 tabular">404</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">This page doesn&apos;t exist</h1>
      <p className="mt-2 text-sm text-ink-2">The link may be old, or the problem or sheet may have moved.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/today" className="btn btn-primary">
          Go to Today
        </Link>
        <Link href="/library" className="btn">
          Browse problems
        </Link>
      </div>
    </div>
  );
}
