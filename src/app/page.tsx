import Link from "next/link";
import { BookOpenCheck, Building2, CalendarDays, Code2, Flame, Gauge, Image as ImageIcon, Layers, Lock, RefreshCw, Sigma, UsersRound } from "lucide-react";
import { DEMO_PROFILE } from "@/lib/demo";
import { PLATFORMS } from "@/lib/platforms/meta";
import { profileQuery } from "@/lib/share";
import { PlatformDot } from "@/components/PlatformDot";

const FEATURES = [
  { icon: Code2, title: "Practice arena with an editor", body: "Original problems with a built-in judge. Write JavaScript or Python in the browser, run the samples, submit against hidden tests, or take a timed mock interview." },
  { icon: Layers, title: "Every popular DSA sheet", body: "Striver, Love Babbar 450, NeetCode, Blind 75, Grind, LeetCode study plans, CP-31 and the A2OJ ladders, with progress saved per problem." },
  { icon: Building2, title: "Company-wise questions", body: "Browse problems asked at Amazon, Google, Microsoft and hundreds more, built from public company tags, with direct links to solve them." },
  { icon: UsersRound, title: "Study groups", body: "Make a group with friends and see who solved which problem. Set challenges and climb the weekly leaderboard together." },
  { icon: Flame, title: "Streaks, XP and a daily plan", body: "Today's problem, your due revisions and the next item on your sheet in one place. Earn XP and achievements, keep a streak with rest-day freezes." },
  { icon: RefreshCw, title: "Live for every viewer", body: "Stats refresh whenever anyone opens your profile (10-minute cache), not only when you log in. Recruiters never see stale numbers." },
  { icon: Sigma, title: "A score you can audit", body: "CodScore shows every part of its formula: problem solving, contest strength, consistency and development. Nothing hidden." },
  { icon: CalendarDays, title: "Contest calendar feed", body: "Codeforces, LeetCode, CodeChef and AtCoder in one list, plus a subscribable calendar URL with reminders that reaches your phone." },
  { icon: BookOpenCheck, title: "Spaced-repetition revision", body: "Track problems with notes and tags. Each one comes back for review just before you'd forget it, so solving turns into remembering." },
  { icon: Gauge, title: "A ladder built for you", body: "Unsolved Codeforces problems from your rating up to +300, weighted toward the tags you've practised least." },
  { icon: ImageIcon, title: "README card", body: "One line of Markdown puts a self-updating SVG stats card on your GitHub profile, portfolio or Notion." },
  { icon: Lock, title: "One sign-in, nothing else", body: "Sign in with Google: we read only your name and picture, never your email. Your progress syncs to your account so you can pick up on any device." },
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
          CodFollow merges your problem solving, contest ratings and projects into a single dashboard. Practise in the built-in editor, follow any DSA sheet, prepare company-wise and solve alongside friends in groups. Free, with one-click Google sign-in.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/signin?next=%2Ftoday" className="btn btn-primary !px-5 !py-2.5 !text-base">
            <Code2 size={16} aria-hidden /> Start coding free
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
            ["Sign in with Google", "One click, no password. Your progress is saved to your account on every device."],
            ["Pick what to practise", "Solve in the built-in editor, follow a sheet, or prepare for a company."],
            ["Track and share", "Add your public handles for a merged dashboard, then share one link or join a group."],
          ].map(([t, b], i) => (
            <li key={t} className="card p-5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-sm font-semibold">{i + 1}</div>
              <h3 className="mt-3 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-ink-2">{b}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 text-center">
          <Link href="/signin?next=%2Ftoday" className="btn btn-primary !px-5 !py-2.5">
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
