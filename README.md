# CodFollow

A live, shareable coding profile that merges **LeetCode, Codeforces, CodeChef, AtCoder, GeeksforGeeks,
HackerRank and GitHub**. It also has a contest calendar you can subscribe to, a spaced-repetition
revision tracker and a practice ladder built from your own history. No sign-up, and no personal data
stored on the server.

See [`docs/ANALYSIS.md`](docs/ANALYSIS.md) for the competitive teardown this project is based on.

## Features

| Page | What it does |
|---|---|
| `/dashboard` | Your merged stats: total solved, active days, streaks, rated contests, a unified heatmap (problem solving and GitHub), a multi-platform rating chart, difficulty/platform split, topic analysis, interview-core coverage, badges, projects and next-step insights. One platform filter scopes the whole page |
| `/p?name=…&cf=…&lc=…` | Public, server-rendered portfolio. Fresh for every visitor (10-minute cache), no owner login needed |
| `/api/card?…` | Self-updating SVG stats card for READMEs (`&theme=dark` for dark) |
| `/contests` | Upcoming Codeforces / LeetCode / CodeChef / AtCoder contests with countdowns, Google Calendar links, `.ics` downloads, in-tab reminders and a subscribable feed at `/api/contests/ics?p=cf,lc,cc,ac&remind=30` |
| `/tracker` | Paste problem URLs (title, difficulty and tags resolved automatically), add notes and tags, then review on a spaced-repetition schedule. JSON export/import |
| `/sheets` | Free curated "Interview Core" sheet (122 problems, every link validated against LeetCode), CSV sheet import, and a **personal Codeforces ladder** of unsolved problems just above your rating, biased toward your weakest tags |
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
npm test           # unit tests (parsers, streaks, scoring, SRS, ICS)
npm run build
npx tsx scripts/smoke.mts   # live check of every platform adapter
```

Optional environment variables are listed in [`.env.example`](.env.example).
`GITHUB_TOKEN` raises GitHub's limit from 60 to 5,000 requests per hour.

Deploys to Vercel as-is: no database, and every API route is cache-friendly.

## Architecture

```
src/lib/platforms/   one adapter per site → normalised PlatformStats
src/lib/aggregate.ts merge calendars, streaks, topics, CodScore, insights (pure, runs on server and client)
src/lib/contests.ts  contest feeds; src/lib/ics.ts RFC 5545 output
src/lib/ladder.ts    personalised Codeforces practice
src/lib/srs.ts       spaced repetition
src/app/api/*        stats, card, contests (+ics), question resolver, ladder
src/app/*            pages; client state is local-first (localStorage)
```

Each adapter fails on its own: if a site is down, rate-limits or the handle is wrong, that one platform shows a clear message and the rest of the profile still loads.
Requests go through a TTL cache with in-flight de-duplication (`src/lib/http.ts`) to stay within each site's rate limits.

## Data sources

Only public data is read. Sources are LeetCode GraphQL, the Codeforces API, AtCoder's history JSON and the
AtCoder Problems API, CodeChef and GitHub public profile pages, the GeeksforGeeks and HackerRank public
profile endpoints, and the GitHub REST API. CodFollow is not affiliated with any of these platforms.
Site formats change; adapter parsers are covered by fixtures in `tests/`.
