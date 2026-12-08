# CodFollow

A live, shareable coding profile that merges **LeetCode, Codeforces, CodeChef, AtCoder, GeeksforGeeks,
HackerRank and GitHub**, plus a place to actually practise:
- a built-in practice arena with an editor and judge
- every popular DSA sheet
- company-wise question lists and a searchable library of every public problem
- study groups that show who solved what
- a daily plan with streaks, XP and achievements

Users sign in with Google (name and picture only, never email). Progress is saved in the browser first and synced to the account, so it follows the user to any device. Public portfolios (`/p`), the README card and the contest calendar feed work without signing in.

See [`docs/ANALYSIS.md`](docs/ANALYSIS.md) for the competitive teardown this project is based on.

## Features

### Your profile

| Page | What it does |
|---|---|
| `/today` | Daily home: today's LeetCode problem, Codeforces and arena problems of the day, due revisions, the next contest. Also shows XP and levels, a streak with one automatic rest day a week, a weekly goal and achievements |
| `/dashboard` | Merged stats: total solved, active days, streaks, rated contests, a unified heatmap (problem solving and GitHub), a multi-platform rating chart, difficulty/platform split, topic analysis, interview-core coverage, badges, projects and next-step insights. One platform filter scopes the whole page |
| `/review` | Year in review: monthly activity, top topics and sheets, difficulty split and achievements, with a copyable summary |
| `/p?name=…&cf=…&lc=…` | Public, server-rendered portfolio. Fresh for every visitor (10-minute cache), no owner login needed |
| `/api/card?…` | Self-updating SVG stats card for READMEs (`&theme=dark` for dark) |

### Practice

| Page | What it does |
|---|---|
| `/arena` | Practice arena of **original** problems with a built-in judge. It has a CodeMirror editor. JavaScript and Python run in the browser (Web Worker / Pyodide). You can run the samples, submit against hidden tests, take timed mock interviews, and open a scratch editor for any external problem. C++ and Java are available when a Piston or Judge0 server is configured |
| `/sheets` | Every major DSA sheet with per-problem progress:<br>• Striver A2Z, 180, 150 and 75<br>• Love Babbar 450, Apna College 375, Arsh Goyal, Fraz<br>• NeetCode 150/250, Blind 75, Grind 75/169<br>• LeetCode 75, Top Interview 150, Top 100 Liked, SQL 50<br>• CP-31, the A2OJ ladders<br>Also includes CSV sheet import and a personal Codeforces ladder of unsolved problems just above your rating |
| `/companies` | Company-wise interview problems from GeeksforGeeks' public company tags, with LeetCode's public company directory linked out (its lists need Premium). Includes filters, per-company progress and interview-experience links |
| `/library` | One searchable catalog of every public LeetCode, Codeforces and AtCoder problem. Filter by topic, difficulty or rating; see solved marks from your Codeforces handle and tracker; add to the tracker, open in the editor, or pick a random unsolved problem |
| `/tracker` | Paste problem URLs (title, difficulty and tags resolved automatically), add notes and tags, then review on a spaced-repetition schedule. JSON export/import |

### Compete

| Page | What it does |
|---|---|
| `/contests` | Upcoming Codeforces / LeetCode / CodeChef / AtCoder contests with countdowns, Google Calendar links, `.ics` downloads, in-tab reminders and a subscribable feed at `/api/contests/ics?p=cf,lc,cc,ac&remind=30` |
| `/groups` | Private study groups:<br>• invite link, weekly and all-time leaderboard, live activity feed<br>• a **solved-by-whom matrix** for any built-in sheet, with "solved by friends, not by me" picks<br>• pinned group challenges<br>Codeforces and LeetCode solves are detected from public handles |
| `/compare` | Friends leaderboard across platforms, with ratings normalised between sites |

### CodScore (0–1000, formula shown in the app)

- **Problem solving (400):** log-scaled, difficulty-weighted solves (easy ×1, medium ×2, hard ×3; Codeforces weighted by problem rating).
- **Contest strength (350):** best normalised rating (75%) + second best (25%), plus up to 50 for rated-contest count.
- **Consistency (150):** active days in the last year.
- **Development (100):** GitHub contributions and stars.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run build
npx tsx scripts/smoke.mts   # live check of every platform adapter
npm run arena:build         # rebuild arena problem data and verify reference solutions
```

Optional environment variables are listed in [`.env.example`](.env.example):
- `GITHUB_TOKEN` raises GitHub's limit from 60 to 5,000 requests per hour.
- `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` point groups at a hosted libSQL database. Without them, a SQLite file at `./data/codfollow.db` is used.
- `PISTON_URL`, or `JUDGE0_URL` with `JUDGE0_KEY`, enables server-side C++ and Java in the arena.

### Deploying to Vercel

1. Import the repository in Vercel (framework: Next.js, no build settings needed).
2. Create a Google OAuth client ID ("Web application") with the redirect URI `https://<your-domain>/api/auth/callback/google`.
3. Set environment variables: `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET` (random, 32+ characters) and `AUTH_URL` (`https://<your-domain>`).
4. Add a Turso database (Vercel Marketplace or turso.tech) so `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set. Synced progress and groups are stored there. Without it, a temporary database is used and resets on cold starts.
5. Keep Vercel Authentication limited to preview deployments, so the production URL is public.

## Sign-in and sync

- **Gate.** `src/proxy.ts` sends signed-out visitors to `/signin` for every page except `/`, `/p` and `/signin`. API calls get a 401, except `/api/auth/*`, `/api/card` and `/api/contests/ics`.
- **Google flow.** `src/lib/auth/` runs the OAuth authorization-code flow with PKCE and a nonce. The session is an HMAC-signed, httpOnly cookie that lasts 30 days.
- **What's stored.** The account id stored is a SHA-256 hash of Google's subject id. Only the `openid profile` scopes are requested.
- **Progress sync.** `src/components/auth/AccountSync.tsx` mirrors the progress keys in localStorage (sheets, arena, tracker, activity, goals; see `src/lib/sync/keys.ts`) to `/api/state`. It merges by item id when two devices changed the same key. Signing out uploads pending changes and then clears that account's data from the browser.

## Architecture

```
src/lib/platforms/   one adapter per site → normalised PlatformStats
src/lib/aggregate.ts merge calendars, streaks, topics, CodScore, insights (pure, runs on server and client)
src/lib/contests.ts  contest feeds; src/lib/ics.ts RFC 5545 output
src/lib/ladder.ts    personalised Codeforces practice
src/lib/srs.ts       spaced repetition
src/lib/activity.ts  local activity log: every tick, solve and review emits an event other features build on
src/lib/gamification.ts  XP, levels, forgiving streaks, achievements, weekly goals, year review (pure)
src/lib/arena/       original problem catalog, judge and progress; runners in public/runners/
src/lib/companies.ts, src/lib/library.ts  company directory and problem catalogs from public APIs
src/lib/auth/        Google sign-in (OIDC + PKCE), signed session cookies; src/proxy.ts is the gate
src/lib/sync/        which localStorage keys sync to the account and how copies merge
src/lib/db.ts        libSQL client + idempotent schema
src/lib/groups/      identity, groups, activity sync, who-solved-what, points
src/data/sheets/     sheet JSON (rebuild with npx tsx scripts/sheets-a/<name>.mts or scripts/sheets-b/<name>.mts)
src/app/api/*        stats, card, contests (+ics), question resolver, ladder, daily, library, companies, groups, run
src/app/*            pages; client state is local-first (localStorage)
```

- **Isolated adapters.** Each one fails on its own. If a site is down, rate-limits or the handle is wrong, that platform shows a clear message and the rest of the profile still loads.
- **Rate limits.** Requests go through a TTL cache with in-flight de-duplication (`src/lib/http.ts`) to stay within each site's rate limits.
- **Group accounts.** Groups use an anonymous device key. The browser keeps the token; the server stores only its SHA-256 hash.

## Data sources and content policy

Only public data is read:
- **Profiles:** LeetCode GraphQL, the Codeforces API, AtCoder's history JSON and the AtCoder Problems API, CodeChef and GitHub public profile pages, the GeeksforGeeks and HackerRank public profile endpoints, and the GitHub REST API.
- **Company lists:** the GeeksforGeeks practice listing (company tags).
- **Problem library:** LeetCode's public problem list and company directory, Codeforces `problemset.problems`, and AtCoder Problems' problem and difficulty resources.

Sheets, the library and company lists store **metadata only**: title, difficulty or rating, tags and a link to the original problem. Problem statements belong to their sites and are not copied. LeetCode Premium content is never fetched. Problems in the practice arena are original to this project.

CodFollow is not affiliated with any of these platforms. Site formats change; adapter parsers are covered by fixtures in `tests/`.
