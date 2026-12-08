# Codolio teardown and how CodFollow improves on it

Research date: 7 Dec 2026. Method: render Codolio's public pages (landing page, help center, leaderboard,
contest calendar, a public profile) in a headless browser and watch the network calls they make. No
logged-in areas were accessed, and no Codolio code, text or assets were copied.

## What Codolio offers

| Area | Codolio | Notes |
|---|---|---|
| Profile tracker | Aggregates LeetCode, GFG, CodeChef, Codeforces, InterviewBit, Code360, HackerRank and GitHub. Shows questions solved, active days, submissions heatmap, max/current streak, contests attended, rating graph, awards, DSA topic analysis, difficulty/platform split and contest rankings | Requires sign-up to create |
| C-Score | Single 0–900 "balance" score across DSA, CP and development, used for a global leaderboard | Formula not published |
| Sync | On demand: stats refresh **only when the owner opens their profile while logged in**, with a 15-minute cooldown | Visitors can see stale data |
| Verification | Paste a code into a profile field (name/summary) on each site | Unlocks card and leaderboard |
| Question tracker | Workspace with tags, linked notes, revision reminders; Chrome extension; CSV/XLSX sheet import; collaborative sheets | Login wall for notes and my sheets |
| Company-wise kits | Company question banks (Google, Amazon, …) with 45-day / 6-month / all-time modes | **Paid** |
| Event tracker | Contest list for Codeforces, CodeChef, LeetCode, AtCoder, GFG and others, with "subscribe" in-app | No calendar feed |
| Card | Shareable "Codolio Card" image | Requires verification |
| Community | Leaderboard by C-Score/total/ratings; community feed | |

## Gaps we found

1. **Stale public profiles.** Data refreshes only when the owner logs in. A recruiter opening a link sees whatever was last synced.
2. **Opaque score.** C-Score drives ranking but its formula isn't shown, so users can't act on it.
3. **AtCoder missing from profiles.** AtCoder appears in the contest calendar but not in the profile tracker.
4. **Numbers without direction.** Topic analysis is a bar chart; nothing says what to practise next or how far the next rating title is.
5. **Reminders stay inside the app.** There's no calendar feed, so reminders don't reach a phone calendar.
6. **Account required** for the portfolio, notes and personal sheets, plus a paywall on company kits.
7. **Heavy chrome.** Promotional banners on every page compete with the data.
8. **Personal data.** Accounts are tied to an email address. CodFollow avoids that class of risk entirely by storing no personal data on the server.

## What CodFollow does differently

| Gap | CodFollow |
|---|---|
| Stale profiles | Every view fetches fresh stats (10-minute server cache plus CDN `s-maxage`), with no login needed |
| Opaque score | **CodScore** (0–1000) shows each part, its points and the formula in the UI (`src/lib/aggregate.ts`) |
| Missing AtCoder | Seven sources: LeetCode, Codeforces, CodeChef, AtCoder, GeeksforGeeks, HackerRank and GitHub (`src/lib/platforms/*`) |
| No direction | Insights: weakest interview-core topics, points to the next rating title, streak-at-risk alerts and 30-day momentum. Cross-site rating normalisation |
| In-app reminders | Subscribable **iCalendar feed** (`/api/contests/ics?p=cf,lc&remind=30`), Google Calendar links, per-contest `.ics`, browser notifications |
| Account wall / paywall | No accounts. Handles live in the share URL; tracker, sheets and friends are local-first with JSON export/import. All sheets free |
| Generic practice | **Personal Codeforces ladder**: unsolved problems from your rating to +300, biased toward your least-practised tags |
| Revision reminders | Real **spaced repetition** (SM-2 variant) with Forgot/Hard/Good/Easy grading |
| Global leaderboard only | **Friends leaderboard** across platforms, ranked by normalised rating strength |
| Card | Self-updating **SVG card** for GitHub READMEs (`/api/card?...&theme=dark`) |
| Accessibility | Colour-blind-validated palette, table view for every chart, keyboard focus, light and dark themes |

## Second wave: practice, sheets, companies and groups

| Area | CodFollow |
|---|---|
| Practice platform | **Practice arena** of 51 original problems with hidden tests, a CodeMirror editor and in-browser judging (JavaScript in a Web Worker, Python via Pyodide). Also timed mock interviews, and a scratch editor for any external problem. C++/Java through an optional Piston or Judge0 server |
| Sheets | 31 free sheets (about 5,500 problems): Striver A2Z/180/150/75, Love Babbar 450, Apna College, Arsh Goyal, Fraz, NeetCode 150/250, Blind 75, Grind 75/169, LeetCode study plans, SQL 50, CP-31 and the A2OJ ladders. Every link was validated against the live site |
| Company-wise lists | 700+ companies. Problem lists come from GeeksforGeeks' public company tags. LeetCode's company directory (names and counts) is linked out, because LeetCode's per-company lists are Premium-only and are not fetched |
| Problem library | Every public LeetCode, Codeforces and AtCoder problem in one searchable catalog, with solved marks and a random-unsolved pick |
| Social practice | **Groups** with invite links, a solved-by-whom matrix for any sheet, "solved by friends, not me" picks, challenges, a weekly leaderboard and a feed. Identity is an anonymous device key; only its hash, a display name and public handles are stored |
| Retention | **Today** page with the daily problems, due reviews and next contest. XP and levels, a forgiving streak with rest days, 22 achievements, a weekly goal and a year-in-review page |

Content policy: sheets, the library and company lists store metadata and links only; problem statements are never copied.

## Deliberately not built (yet)

- **Account verification and a global leaderboard.** A global ranking needs verified handle ownership. A stateless option (HMAC-signed share links after a bio-code check) is a natural next step.
- **Browser extension** for one-click saving from problem pages.
- **Cloud sync of personal progress.** Groups mirror activity to the server, but the tracker and sheet ticks are still local-first, with JSON export/import.
