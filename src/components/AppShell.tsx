"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpenCheck, Building2, CalendarDays, CalendarRange, Code2, Gauge, Layers, Library, Link2, Menu, Moon, Sun, Sunrise, Trophy, UsersRound, Users, X,
} from "lucide-react";
import { ActivitySync } from "./groups/ActivitySync";
import { AchievementToast } from "./engagement/AchievementToast";
import { AccountSync } from "./auth/AccountSync";
import { UserMenu } from "./auth/UserMenu";
import { useSession } from "@/hooks/useSession";

const NAV_SECTIONS = [
  {
    label: "You",
    items: [
      { href: "/today", label: "Today", icon: Sunrise },
      { href: "/dashboard", label: "Dashboard", icon: Gauge },
      { href: "/review", label: "Year in review", icon: CalendarRange },
      { href: "/connect", label: "Connect profiles", icon: Link2 },
    ],
  },
  {
    label: "Practice",
    items: [
      { href: "/arena", label: "Practice arena", icon: Code2 },
      { href: "/library", label: "Problem library", icon: Library },
      { href: "/sheets", label: "Sheets", icon: Layers },
      { href: "/companies", label: "Company-wise", icon: Building2 },
      { href: "/tracker", label: "Revision tracker", icon: BookOpenCheck },
    ],
  },
  {
    label: "Compete",
    items: [
      { href: "/contests", label: "Contests", icon: CalendarDays },
      { href: "/groups", label: "Groups", icon: UsersRound },
      { href: "/compare", label: "Friends", icon: Users },
    ],
  },
];

function ThemeToggle() {
  const [theme, setTheme] = useState<string | null>(null);
  useEffect(() => setTheme(document.documentElement.dataset.theme ?? "light"), []);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      className="btn !px-2"
      aria-label={`Switch to ${next} theme`}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        localStorage.setItem("cf:theme", next);
        setTheme(next);
      }}
    >
      {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const isLanding = path === "/";
  const isSignin = path === "/signin";
  const signedIn = useSession().status === "authenticated";

  const nav = (
    <nav className="flex flex-col gap-4">
      {NAV_SECTIONS.map((section) => (
        <div key={section.label}>
          <div className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wider text-ink-3">{section.label}</div>
          <div className="flex flex-col gap-0.5">
            {section.items.map(({ href, label, icon: Icon }) => {
              const active = path === href || path.startsWith(href + "/");
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm transition-colors ${
                    active ? "bg-accent-soft text-ink font-medium" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                  }`}
                >
                  <Icon size={16} aria-hidden /> {label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen">
      <AccountSync />
      <ActivitySync />
      {/* Achievements belong to an account: a signed-out visitor has none to announce (or to mark as seen). */}
      {signedIn && <AchievementToast />}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur">
        {!isLanding && !isSignin && (
          <button className="btn !px-2 lg:hidden" aria-label="Open navigation" onClick={() => setOpen((o) => !o)}>
            {open ? <X size={16} /> : <Menu size={16} />}
          </button>
        )}
        <Link href="/" prefetch={false} className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-accent-ink">
            <Trophy size={15} aria-hidden />
          </span>
          CodFollow
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {isLanding && signedIn && (
            <Link href="/today" className="btn btn-primary">
              Open app
            </Link>
          )}
          <ThemeToggle />
          {!isSignin && <UserMenu compact={isLanding} />}
        </div>
      </header>
      {isLanding || isSignin ? (
        <main>{children}</main>
      ) : (
        <div className="mx-auto flex max-w-[1400px]">
          <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 overflow-y-auto border-r border-line p-3 lg:block">{nav}</aside>
          {open && <div className="fixed inset-x-0 top-14 z-20 border-b border-line bg-surface p-3 lg:hidden">{nav}</div>}
          <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
        </div>
      )}
    </div>
  );
}
