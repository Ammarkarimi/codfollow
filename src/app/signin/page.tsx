import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Code2, Layers, Trophy, UsersRound } from "lucide-react";
import { authSecret, googleConfig, readSession, safeNext, SESSION_COOKIE } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const ERRORS: Record<string, string> = {
  not_configured: "Google sign-in isn't set up on this server yet. The site owner needs to add the Google client ID and secret.",
  cancelled: "Sign-in was cancelled. You can try again whenever you're ready.",
  expired: "The sign-in took too long. Please try again.",
  state: "That sign-in attempt was already used or started in another tab. Please try again.",
};

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export default async function SignIn({ searchParams }: Props) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  const error = typeof sp.error === "string" ? sp.error : null;

  const session = await readSession((await cookies()).get(SESSION_COOKIE)?.value, authSecret());
  if (session) redirect(next);

  const configured = !!googleConfig();
  const message = error ? (ERRORS[error] ?? "Google couldn't complete the sign-in. Please try again.") : !configured ? ERRORS.not_configured : null;

  return (
    <div className="mx-auto grid min-h-[70vh] max-w-4xl items-center gap-10 px-5 py-12 md:grid-cols-2">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Sign in and start coding</h1>
        <p className="mt-3 text-ink-2">One Google sign-in gives you the practice arena, every DSA sheet, company-wise lists and study groups. Your progress is saved to your account and follows you to any device.</p>
        <ul className="mt-6 space-y-3 text-sm">
          {[
            [Code2, "Solve original problems in the built-in editor"],
            [Layers, "Track Striver, Love Babbar, NeetCode and 28 more sheets"],
            [UsersRound, "See which problems your friends solved"],
            [Trophy, "Keep a streak, earn XP and achievements"],
          ].map(([Icon, text]) => {
            const I = Icon as typeof Code2;
            return (
              <li key={text as string} className="flex items-center gap-2.5">
                <I size={16} className="text-accent" aria-hidden /> {text as string}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="card order-first p-6 sm:p-8 md:order-none">
        <h2 className="text-lg font-semibold">Welcome to CodFollow</h2>
        <p className="mt-1 text-sm text-ink-2">Free. No password to remember.</p>
        {message && (
          <p role="alert" className="mt-4 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
            {message}
          </p>
        )}
        {configured ? (
          <a
            href={`/api/auth/google?next=${encodeURIComponent(next)}`}
            className="mt-5 flex w-full items-center justify-center gap-3 rounded-lg border border-[#dadce0] bg-white px-4 py-2.5 text-sm font-medium text-[#1f1f1f] shadow-sm transition hover:bg-[#f8f9fa]"
          >
            <GoogleMark /> Continue with Google
          </a>
        ) : (
          <button disabled className="mt-5 flex w-full cursor-not-allowed items-center justify-center gap-3 rounded-lg border border-line px-4 py-2.5 text-sm font-medium opacity-60">
            <GoogleMark /> Continue with Google
          </button>
        )}
        <p className="mt-4 text-xs text-ink-3">
          We only read your Google name and profile picture, never your email or contacts. Groups see the display name you choose.
        </p>
      </div>
    </div>
  );
}
