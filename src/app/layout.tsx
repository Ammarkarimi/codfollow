import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/AppShell";
import { siteUrl } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "CodFollow: your coding profile, live", template: "%s · CodFollow" },
  description:
    "One live, shareable dashboard for LeetCode, Codeforces, CodeChef, AtCoder, GeeksforGeeks, HackerRank and GitHub. A built-in coding arena, every major DSA sheet, company-wise lists, study groups, contest calendar and spaced-repetition revision. Sign in with Google to start.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0b" },
  ],
};

// Set the theme before paint so there is no light/dark flash.
const themeScript = `try{var t=localStorage.getItem("cf:theme");if(!t){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
