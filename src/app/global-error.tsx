"use client";

/**
 * Last-resort boundary for errors in the root layout itself. It replaces the whole document, so it
 * cannot rely on globals.css or the app shell: styles are inline and the theme comes from localStorage.
 */
const themeScript = `try{var t=localStorage.getItem("cf:theme");if(!t){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){}`;
const css = `
:root{color-scheme:light;--bg:#f6f7f9;--fg:#191919;--muted:#4d5259;--accent:#1f63b6;--accent-ink:#fff}
[data-theme="dark"]{color-scheme:dark;--bg:#0b0b0b;--fg:#efefef;--muted:#b3b3b3;--accent:#4596ee;--accent-ink:#0b0b0b}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:28rem;padding:2rem;text-align:center}
h1{font-size:1.5rem;margin:0 0 .5rem}
p{color:var(--muted);font-size:.875rem;line-height:1.5;margin:0 0 1.5rem}
button,a{display:inline-block;border-radius:9px;padding:.5rem .9rem;font-size:.875rem;font-weight:500;margin:0 .25rem;cursor:pointer;text-decoration:none}
button{background:var(--accent);color:var(--accent-ink);border:0}
a{color:var(--fg);border:1px solid rgba(128,128,128,.35)}
`;

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  console.error(error);
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>Something went wrong · CodFollow</title>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>
        <main role="alert">
          <h1>Something went wrong</h1>
          <p>CodFollow hit an unexpected error while loading. Your progress is saved to your account.</p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
          {/* A full reload on purpose: the app shell itself failed, so client navigation can't be trusted. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">Home</a>
        </main>
      </body>
    </html>
  );
}
