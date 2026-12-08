# MEMEJURY
> Every meme deserves a verdict.

![MEMEJURY icon](assets/icon.png)

**Public demo post:** https://www.reddit.com/r/shiva01/comments/1yg4ial/memejury_official_demo_the_coin_jar_verdict/

MEMEJURY is a daily comedy courtroom built on Reddit with Devvit Web. Each UTC day has two 12-hour sessions. Players post one meme per session, react W or L to the rest of the gallery, and wait for the court to seal and name a winner. The next session opens immediately. The cases, cast, copy, and SVG art are original to the project; the app has no external AI or third-party data dependency.

**Verification status:** local checks pass. The live Reddit runtime - scheduler, media re-hosting, comments, flair, and the public demo post - has not been verified in this environment. See [Local verification](#local-verification) and [Live verification pending](#live-verification-pending).

## The session loop

1. **Read the case.** The Court Clock shows the current session and time left.
2. **Post one meme.** Text is required; one image is optional. The gallery keeps authors anonymous until the result.
3. **React W/L.** React to as many memes as you like. One current reaction per meme; click again to remove it, or click the other button to switch.
4. **Seal and result.** At 11:58 or 23:58 UTC the court seals for two minutes. At 12:00 or 00:00 UTC the result names the winner, and the next session is already open.

## Schedule (UTC, server-authoritative)

| UTC window | Phase | Posting | W/L |
| --- | --- | --- | --- |
| 00:00-11:58 | Day Session open | Yes | Yes |
| 11:58-12:00 | Day seal | No | No |
| 12:00-23:58 | Night Session open | Yes | Yes |
| 23:58-00:00 | Night seal | No | No |

- **Posting and W/L share the same session window.** There is no submit-by-day / vote-by-night split.
- **One meme per player per session.** A player may edit or withdraw it until the seal.
- **One current reaction per meme per player.** Self-reactions are rejected.
- **Ties** go through 30-, 15-, and 1-minute runoff rounds, then fewer L, most W, earliest submission, and lowest caption id (`src/server/runoff.ts`).
- **Clerk's Exhibits** are labeled house content and remain last in the gallery.
- The client renders server timestamps. It cannot move a deadline.

## Implemented features

### Feed and daily court

- Deterministic case per session: docket-style title, category, difficulty, scenario, and optional exhibit art.
- Composer accepts 2-220 characters and one optional image, with optional alt text.
- The viewer's own newest meme is pinned first. Other players follow the server-side hot score `(wins - 0.5 * losses) / (ageHours + 2)^0.6`, then net score, W, earliest `createdAt`, and id. Clerk's Exhibits are the stable tail.
- The feed sorts the current session in memory. This is session-scale ordering, not a 1M-scale feed guarantee.
- Live Top 10 and the result stay based on server tallies, not the client.
- The Court Clock renders the session deadline from server timestamps. The room's visual day/night theme follows the viewer's local time; the court schedule stays UTC.
- Pending results are sealed. Empty leaderboards, profiles, and sessions say so instead of inventing activity.

### Replies, images, and mentions

- Player memes have a reply thread. Clerk's Exhibits are house content and cannot be replied to.
- Reply text is required (2-180 characters). One image is optional: PNG/JPEG/WEBP/GIF, 20 MB cap, optional alt text.
- One reply per user per player meme, up to 50 replies loaded.
- The thread shows two replies initially; **Show N more** reveals five at a time.
- `u/username` mentions (3-20 characters) render as links to Reddit profiles.
- **Combined content limit: 10 new captions and replies per user per UTC day.** Edits, withdrawals, and votes do not count. The 11th content post is rejected with a clear daily-limit message.
- Image uploads: 30 per user per UTC day for device/file uploads; 10 per user per UTC day for URL imports.

### Progression and identity

XP:

| Action | XP |
| --- | ---: |
| New caption | +10 |
| Vote received at result | +1 |
| 1st / 2nd / 3rd place | +50 / +20 / +10 |
| Casting a vote | +2 |

Aura is a separate server-side reputation score and may go negative: +5 per new caption, +2 per vote received, +100 / +50 / +25 for 1st-3rd, and -10 for last place when the session has at least three players.

Levels and titles use `LEVEL_THRESHOLDS` in `src/shared/constants.ts`:

| Level | XP | Title |
| ---: | ---: | --- |
| 1 | 0 | Lurker in the Gallery |
| 2 | 50 | Petitioner |
| 3 | 150 | Jury Rookie |
| 4 | 300 | Brief Writer |
| 5 | 500 | Cross-Examiner |
| 6 | 800 | Case Cracker |
| 7 | 1,200 | Courtroom Regular |
| 8 | 1,700 | Meme Advocate |
| 9 | 2,400 | Chief Justice of Chaos |
| 10 | 3,200 | Legend of the Docket |

Rank titles come from leaderboard position (`src/shared/titles.ts`): Meme God (#1), Aura Overlord / Aura Demon / Aura King (#2-#4), Rizz Judge (#5), Savage Supreme (#6), Aura Farmer (#7), Aura Merchant (#8), Chaos Lawyer (#9), Courtroom Regular (#10-#19), Petitioner (#20+). Achievement titles are separate.

Leaderboards: **Daily** (latest completed session), **Weekly** (ISO week), and **All-time**. Each shows the top 20 and pins the signed-in viewer when they are outside the top 20. Empty and pending states are explicit.

### Certificates

A certificate is generated per real result, not per view:

- Archived only when a new result is computed. Existing stored results are not backfilled.
- Archive limit: 365 sessions per player, newest first.
- A4 landscape PNG, 3508 x 2480, with a title badge, the winning meme image and text, username, rank, W-L/net, competition period, and the **OFFICIAL MEMEJURY CHAMPION** seal.
- **Download PNG** draws the certificate, uploads the PNG data URL through `/api/exhibit/upload`, and opens the returned Reddit-hosted image for saving or long-press. If the host is unavailable, the client falls back to native file share or a direct PNG download.
- **Share to other apps** uses `navigator.share` with the PNG file when available, otherwise downloads the PNG.
- **Share to Reddit is removed from the UI.** No certificate, result, badge, meme, or verdict surface exposes a Reddit share control. The old as-user text share endpoint may remain in the backend, but the UI does not use it.
- Certificates never create a new feed post.

### Hall of Fame and mobile

- The **Hall of Fame popup** opens on a verdict with the champion, top three, judge quip, and celebration effects. It is a client-side presentation of the stored result, not a backend Hall of Fame record.
- The home screen includes a small court/judge scene as a visual banner.
- The **mobile bottom navigation** switches between Feed, Top 10, Votes, and Previous.
- Touch targets are at least 44 px. Calm motion respects `prefers-reduced-motion`; no audio autoplays.

## Reddit-native integration

- **Scheduler.** One Devvit task, `court-clock`, runs on `*/2 * * * *` (every two minutes). It ensures the current session's custom post exists, posts the seal comment, computes and announces results for the previous two sessions for recovery, and attempts weekly flair on Mondays.
- **Daily posts.** Each session gets its own custom post with the case title and the MEMEJURY line.
- **Comments.** The scheduler posts a seal comment at each close and a verdict comment after the result. The verdict comment names the champion, winning meme, reactions, judge quip, and top three, and is stickied when possible. If sticky fails, the comment still posts. It mirrors to the configured demo post when different.
- **Flair (best-effort).** Daily Champion, a 3+ day streak flair, and Weekly Chief Justice on Mondays.
- **Subscribe.** Uses the Devvit `SUBSCRIBE_TO_SUBREDDIT` as-user permission.
- **Moderation.** Whitelisted report reasons; three unique reports auto-hide a meme for review; moderators can remove reported memes; Clerk's Exhibits cannot be reported.
- **Funnel analytics.** A Redis hash records nine aggregate events per UTC day. There is no per-user analytics record and no external analytics SDK.
- **Rate limits (server-side, per user).** One meme per session; one reply per meme; 10 combined captions + replies per UTC day; 30 device image uploads and 10 URL imports per UTC day; 120 reactions/hour; 10 reports/day; 5 shares/day; 3 subscriptions/day.
- **Sharing.** External share uses the native share sheet or clipboard. **Share-to-Reddit controls were removed from the UI.**

## Content

- 36 original cases in 12 categories (3 per category).
- 44 original Clerk's Exhibit captions; 4 are seeded into each session.
- 40 original judge quips.
- 16 original SVG exhibit stickers in `public/exhibits`.
- No copied comedy IP, no external AI, and no external imagery beyond the local Snoo mark. Courtroom art is local SVG/CSS.

## Screenshots (local preview / sample data)

All images below are **local preview renders from the mock harness**, not live Reddit activity. They use the neutral `LocalPreview` identity, house content, and sample verdict data where noted.

![Court, clock, and gallery](screenshots/preview-day-court.png)

*Court, Court Clock, composer, and gallery - local preview, night theme.*

![Gallery and Clerk's Exhibits](screenshots/preview-night-gallery.png)

*Gallery with Clerk's Exhibits labeled as house content - local preview.*

![Expanded reply thread](screenshots/meme-replies-expanded.png)

*Reply thread with sample replies, mentions, and reveal-more behavior - local preview, sample data.*

![Hall of Fame winner](screenshots/hall-of-fame-winner-1440.png)

*Hall of Fame winner popup - local preview, sample verdict data.*

![Leaderboards](screenshots/preview-leaders.png)

*Daily, weekly, and all-time leaderboards with an honest empty state - local preview.*

![Profile and certificates](screenshots/preview-you.png)

*Profile, titles, certificates, achievements, and case history - local preview, zero state.*

![Mobile navigation](screenshots/preview-day-mobile.png)

*Mobile layout and bottom navigation - local preview.*

## Architecture

MEMEJURY is a Devvit Web 0.15.4 application.

- **Client:** React 19.3.1 + Vite 8.3.7 inside the Reddit webview. `game.html` is the expanded Devvit post entrypoint; `splash.html` is the inline entrypoint.
- **Server:** Hono 4.13.17 in the Devvit Node.js serverless environment, using Devvit Redis, scheduler, realtime, media, and Reddit APIs.
- **Transport:** typed API surfaces in `src/shared/api.ts`. The client never computes authoritative phases, tallies, or results.
- **State:** Devvit Redis. There is no external database, analytics service, image host, or model provider.

```text
src/shared/              types, phases, scoring, cases, clerk data, judge lines,
                         titles, constants
src/server/              case service, submissions, voting, verdict, runoff,
                         certificates, leaderboards, players, moderation,
                         Reddit integration, court clock, rate limits, funnel
src/server/routes/       API, menu, scheduler, triggers, forms
src/client/              game entry, hooks, components, CSS system
public/exhibits/         16 original SVG sticker assets
tools/                   dev-only preview harness and Playwright checks
screenshots/             local preview captures used by this README
```

## Local verification

Recorded 2026-12-08 on **Node 24.11.1** and **npm 11.6.2**.

- `npm run test:types` - passed.
- `npm run lint` - passed with 0 errors and 4 `react-refresh/only-export-components` warnings in `src/client/components/TitleBadge.tsx`.
- `npm run test:unit` - **66 tests, 66 passed, 0 failed**.
- `npm run build` - passed (`Build complete`).
- Preview harness - day on 4173 and night on 4174 both healthy.
- `node tools/smoke-test.mjs` - **SMOKE PASS**: mocked API, `LocalPreview` identity, honest zero/empty states, mobile width 390 at viewport 390, no console or page errors.
- `node tools/e2e-upload-feed.mjs` - **E2E PASS**: text-only warning, image data URL in the feed, own meme first, higher hot score before lower, Clerk's Exhibits last, self-reaction disabled, mobile 390/390, no console or page errors.
- `node tools/e2e-certificate.mjs` - **CERTIFICATE E2E PASS**: no Share to Reddit control, external share and Download PNG present, winning meme image and caption rendered, rank #1, W-L/net, competition period, champion seal, 3508 x 2480 export, `/api/exhibit/upload` data-URL upload, hosted-image link, mobile 390/390, no console or page errors.
- `node tools/e2e-replies.mjs` - **REPLY E2E PASS**: text and image replies stored and rendered, image preview/removal/re-attach, alt text, combined counter 1/10 after a caption and 3/10 after two replies, 10/10 rejection with the daily-limit message, no Reddit-share control in replies, no console or page errors.

These checks exercise the local mock harness. They do not prove the live Reddit runtime.

### Live verification pending

Not verified live in this environment:

- The Reddit in-app file picker and live media re-hosting.
- Scheduler execution, daily post creation, seal/verdict comments, sticky behavior, and flair writes.
- Production Redis behavior and rate-limit counters.
- Subscriptions and moderation actions.
- Certificate hosted-image saving/long-press in the Reddit webview and external native share.
- The public demo post.

## Getting started

Prerequisites: Node.js 24+ and npm.

```bash
npm install
npm run test:types
npm run lint
npm run test:unit
npm run build
```

Run the local preview:

```powershell
powershell -ExecutionPolicy Bypass -File tools/start-preview.ps1
# Day preview: http://127.0.0.1:4173/game.html?screen=court
# Night preview: http://127.0.0.1:4174/game.html?screen=court
```

Or run a single preview server:

```bash
node --experimental-strip-types tools/preview-server.ts
```

Set the mock phase on Windows PowerShell with `$env:PREVIEW_SESSION='day'` (default is night). Optional smoke and E2E checks:

```powershell
$env:SMOKE_REUSE_PREVIEW='1'; node tools/smoke-test.mjs
node tools/e2e-upload-feed.mjs
node tools/e2e-certificate.mjs
node tools/e2e-replies.mjs
```

The preview harness is a local UI mock. It cannot prove scheduler, Redis, Reddit API, media re-hosting, comment, flair, or live share behavior.

## Private Devvit upload and playtest

Do **not** run `npx devvit publish` or submit the app for public review. The app should stay private through judging.

1. Confirm the Devvit app registration slug. The checked-in `devvit.json` name is `memejury`; update it if the registered slug differs.
2. Create or confirm a **public test subreddit you moderate**, following the current hackathon/Devpost rules for subreddit size and app approval.
3. `npx devvit login` (or `npm run login`).
4. `npx devvit upload` - upload a **PRIVATE** version only.
5. `npx devvit playtest <subreddit>` (or `npm run dev`) to install it on the test subreddit.
6. As a moderator, run **Create fresh demo post** from the subreddit menu. Do **not** reuse an older inline demo post: it does not scroll correctly. The fresh post uses the current default entrypoint and is the post to submit.
7. Copy the new public post URL into the demo placeholder at the top of this file and into `SUBMISSION.md`.
8. Use **Run court clock now** and **Force yesterday's verdict** to exercise posting, sealing, and result transitions without waiting for 12:00 or 00:00 UTC.
9. Test the flow with at least two Reddit accounts: post, edit, withdraw, self-reaction rejection, toggle/switch reactions, reply text and image, mentions, daily-limit rejection, seal rejection, result, certificate, leaderboard, and flair.
10. Keep the upload private and re-run the local checks before submission.

## Not implemented / known limitations

- **No PDF.** Certificates are A4 PNG only.
- **No public verification.** There is no public certificate or result verification service.
- **No backend Hall of Fame.** Hall of Fame is a client popup over the stored verdict; it is not persisted as a separate Hall of Fame record.
- **No 1M-scale guarantee.** The gallery sorts the current session in memory. Pagination and a large-scale feed are future work.
- **Certificate archive starts at the next computed result.** Existing stored results are not backfilled.
- **Scheduler lag.** The clock runs every two minutes, so posts, seal comments, and results can lag by up to one tick. A missed run recovers on the next tick.
- **After-result moderation is best-effort for scoring.** A moderator can hide a meme and adjust the daily board, but an already-stored result is not recomputed.
- **Live Reddit verification is incomplete.** See [Live verification pending](#live-verification-pending).
- **The old inline demo post cannot scroll correctly.** Use **Create fresh demo post**.
- **Scope is Daily Court.** Quick Trial, Caption Battle, Random Word, Special Events, and the Community Case builder are not shipped. Two achievements (`First Duel`, `Duel Specialist`) remain dormant.
- **The public "5 L cancels 1 W" claim was removed.** `weightedNetScore` still exists in `src/shared/scoring.ts` and feeds stored net/aura fields; do not advertise the old rule without a live playtest.
- **License file mismatch.** `package.json` declares BSD-3-Clause, while the checked-in `LICENSE` text currently reads MIT. Reconcile before a public release.

## License

BSD-3-Clause. The package metadata declares `BSD-3-Clause`; see [`package.json`](package.json) and [`LICENSE`](LICENSE).