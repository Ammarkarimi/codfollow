import Link from "next/link";
import { BookOpenCheck, CalendarDays, Gauge, Image as ImageIcon, Layers, Lock, RefreshCw, Sigma, Users } from "lucide-react";
import { DEMO_PROFILE } from "@/lib/demo";
import { PLATFORMS } from "@/lib/platforms/meta";
import { profileQuery } from "@/lib/share";
import { PlatformDot } from "@/components/PlatformDot";

const FEATURES = [
  { icon: RefreshCw, title: "Live for every viewer", body: "Stats refresh whenever anyone opens your profile (10-minute cache), not only when you log in. Recruiters never see stale numbers." },
  { icon: Sigma, title: "A score you can audit", body: "CodScore shows every part of its formula: problem solving, contest strength, consistency and development. Nothing hidden." },
  { icon: CalendarDays, title: "Contest calendar feed", body: "Codeforces, LeetCode, CodeChef and AtCoder in one list, plus a subscribable calendar URL with reminders that reaches your phone." },
  { icon: BookOpenCheck, title: "Spaced-repetition revision", body: "Track problems with notes and tags. Each one comes back for review just before you'd forget it, so solving turns into remembering." },
  { icon: Layers, title: "A ladder built for you", body: "Unsolved Codeforces problems from your rating up to +300, weighted toward the tags you've practised least. Free curated sheets and CSV import." },
  { icon: Users, title: "Friends leaderboard", body: "Compare with classmates across different platforms, with ratings normalised so a Codeforces Expert and a LeetCode Knight can be compared fairly." },
  { icon: ImageIcon, title: "README card", body: "One line of Markdown puts a self-updating SVG stats card on your GitHub profile, portfolio or Notion." },
  { icon: Lock, title: "No account, no email", body: "Public usernames only. Your share link carries your handles. The server stores nothing about you, so there's no personal data to leak." },
];

export default function Landing() {
  const demo = profileQuery(DEMO_PROFILE);
  return (
    <div>
      <section className="mx-auto max-w-5xl px-5 pb-12 pt-16 text-center sm:pt-24">
        <div className="mb-5 flex flex-wrap justify-center gap-2">
          {PLATFORMS.map((p) => (
            <span key={p.id} className="chip">
              <PlatformDot id={p.id} /> {p.name}
            </span>
          ))}
        </div>
        <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">Every coding profile. One live page.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-ink-2">
          CodFollow merges your problem solving, contest ratings and projects into a single dashboard. It tells you what to practise next and reminds you before every contest. Free, with no sign-up.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/connect" className="btn btn-primary !px-5 !py-2.5 !text-base">
            <Gauge size={16} aria-hidden /> Build my profile
          </Link>
          <Link href={`/p?${demo}`} className="btn !px-5 !py-2.5 !text-base">
            See a live demo
          </Link>
        </div>
        <div className="mx-auto mt-12 max-w-[520px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/card?${demo}`} width={520} height={210} alt="Live CodFollow stats card for the demo profile" className="w-full" />
          <p className="mt-2 text-xs text-ink-3">The README card above is generated live from public data.</p>
        </div>
      </section>

      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-px px-5 py-14 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="p-5">
              <Icon size={20} className="text-accent" aria-hidden />
              <h2 className="mt-3 font-semibold">{title}</h2>
              <p className="mt-1.5 text-sm text-ink-2">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-5 py-14">
        <h2 className="text-center text-2xl font-semibold tracking-tight">Up and running in a minute</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            ["Add usernames", "Paste public handles or profile URLs. No passwords and no OAuth pop-ups."],
            ["Get your dashboard", "A merged heatmap, streaks, rating history, topic coverage and next steps."],
            ["Share one link", "Send it to a recruiter, put the card in your README, add friends to compare."],
          ].map(([t, b], i) => (
            <li key={t} className="card p-5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-sm font-semibold">{i + 1}</div>
              <h3 className="mt-3 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-ink-2">{b}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 text-center">
          <Link href="/connect" className="btn btn-primary !px-5 !py-2.5">
            Get started, it&apos;s free
          </Link>
        </div>
      </section>
      <footer className="border-t border-line py-6 text-center text-xs text-ink-3">
        CodFollow reads only public profile data. Not affiliated with any of the platforms listed.
      </footer>
    </div>
  );
}
