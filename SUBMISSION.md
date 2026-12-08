# MEMEJURY
> Every meme deserves a verdict.

**Demo post URL:** https://www.reddit.com/r/shiva01/comments/1yg4ial/memejury_official_demo_the_coin_jar_verdict/

**Repo URL:** `<!-- PASTE THE PUBLIC GITHUB REPO URL HERE -->`

**Demo video:** `<!-- PASTE THE PUBLIC DEMO VIDEO URL HERE (optional) -->`

**Built with:** Reddit Devvit Web 0.15.4, React 19, TypeScript, Vite, Hono, Devvit Redis, scheduler, media, Canvas 2D PNG export, Web Audio, original SVG.

## Description (paste-ready, ~150 words)

MEMEJURY turns a Reddit post into a daily comedy courtroom. Every UTC day has a Day Session (00:00-11:58) and a Night Session (12:00-23:58): post one meme per session, then react W or L to as many others as you like - one current reaction per meme, click again to remove or switch. A two-minute seal closes each session; the Day result lands at 12:00 UTC and the Night result at 00:00 UTC, with ties going to a 30/15/1-minute runoff, then fewer L. The feed is personalized server-side by hot score, with the viewer's newest meme pinned first and Clerk's Exhibits last. The app ships 36 original cases, 44 house captions, and 16 SVG stickers. Progression adds XP, levels, ranks, aura, achievements, and daily, weekly, and all-time leaderboards. Certificates export as an A4 landscape PNG. Limits are enforced on the server, and no fabricated players appear in production.

## Why it fits the hackathon

- **Daily-game loop.** Two real sessions per UTC day, one meme per player per session, a result on the session schedule, and the next session instantly.
- **Reddit-native.** A two-minute scheduler opens a per-session custom post, posts the seal comment, computes and announces results, stickies the verdict comment, and applies champion/streak/weekly flair. Subscribing uses Devvit as-user permissions; external sharing uses the native share sheet, and the UI no longer exposes Reddit-share controls.
- **Delightful and legible.** One primary action per phase, a Court Clock, W/L reactions with toggle/switch behavior, and a result card that ends with a next step.
- **Original content.** 36 cases, 44 Clerk's captions, 40 judge quips, and 16 original SVG stickers. No copied comedy IP and no external AI.
- **Honest systems.** Rejections for self-reactions and closed windows, server-authoritative tallies, idempotent results, a 365-session certificate archive, honest empty states, and no fabricated players in production.

## Rate limits (server-side, per user - not global)

- **One meme per player per session** (edit or withdraw until the seal).
- **One reply per user per meme.** Reply text is required; an image is optional.
- **Combined content posts: 10 per user per UTC day.** New captions and new replies share one server-side Redis limit key. Edits, withdrawals, and votes do not count; the 11th content post is rejected with a clear daily-limit message.
- **Image uploads: 30/day per user** for data/file uploads; **URL imports: 10/day per user**. Captions and replies accept one optional image, PNG/JPEG/WEBP/GIF up to 20 MB, with optional alt text (120 characters).
- 120 reactions/hour, 10 reports/day, 5 shares/day, 3 subscriptions/day per user.

These counters are per user, not global, and are enforced on the server.

## Screenshots (local preview)

All screenshots are local preview renders from the mock harness, using the `LocalPreview` identity and house content. They are not live Reddit activity.

- `screenshots/preview-day-court.png` - court screen with case file, editor, and house exhibits.
- `screenshots/preview-night-court.png` - second court capture from the local preview.
- `screenshots/preview-night-gallery.png` - gallery with Clerk's Exhibits.
- `screenshots/preview-day-mobile.png` - mobile layout.
- `screenshots/preview-leaders.png` - leaderboard tabs.
- `screenshots/preview-you.png` - profile, titles, certificates, history.

## Local verified vs. not live

**Verified locally (2026-12-07):** Node 24.11.1, npm 11.6.2.

- `npm run test:types` - exit 0.
- `npm run lint` - exit 0; 0 errors, 4 `react-refresh` warnings in `TitleBadge.tsx`.
- `npm run test:unit` - 60 tests, 60 pass, 0 fail (including the combined content-post limit test).
- `npm run build` - exit 0 (`Build complete`).
- Preview restart via `tools/start-preview.ps1` - day on 4173 and night on 4174 both healthy.
- Smoke harness (`tools/smoke-test.mjs`) - SMOKE PASS; mocked API, `LocalPreview` identity, honest zero/empty states, no console or page errors.
- Upload/feed E2E (`tools/e2e-upload-feed.mjs`) - E2E PASS: own meme first, Clerk last, image data URL visible, own W/L disabled; hot-score ordering and mobile 390/390 verified.
- Certificate E2E (`tools/e2e-certificate.mjs`) - CERTIFICATE E2E PASS: no Share to Reddit control, external share and Download PNG present, winning meme plus caption, rank #1, W-L/net, period, OFFICIAL MEMEJURY CHAMPION seal, 3508x2480 export.
- Reply E2E (`tools/e2e-replies.mjs`) - REPLY E2E PASS: text/image replies stored and rendered, combined counter 1/10 and 3/10, forced 10/10 rejected with the daily-limit message, no Reddit-share control, no console or page errors.

**Not verified live:** Devvit upload/install, scheduler execution, Redis in production, post creation, seal/verdict comments, sticky behavior, flair writes, Reddit media re-hosting, certificate hosted-image save/long-press in the webview, external native share, subscriptions, and the public demo post. Reply images and the combined 10/day Redis limit were verified locally only; live Reddit media re-hosting, the in-app file picker, and production Redis behavior still need a moderator-authenticated playtest.

## Exact private upload, playtest, and demo-post steps

Do **not** run `npx devvit publish` or submit the app for public review. Keep the upload private. The old `npm run launch` script was removed from `package.json`.

Before uploading, confirm the Devvit app registration slug from the create code. If it differs from the checked-in name in `devvit.json` (currently `memejury`), update `"name"` in `devvit.json` to that app slug before upload.

1. Create or confirm a **public test subreddit you moderate** (target: `r/shiva01`). Follow the current Devpost rule for subreddit size and app approval.
2. `npx devvit login`
3. `npx devvit upload` - upload a **PRIVATE** version.
4. `npx devvit playtest r/shiva01` (or `npm run dev`) to install it on the test subreddit.
5. As the moderator, open the subreddit menu and run **Create fresh demo post**. This creates a NEW public post using the current default (expanded) entrypoint. The older inline-only demo post is invalid for scroll testing, so do not reuse it.
6. Open the new post, copy its public URL, and verify it in incognito, on mobile, and with **2 Reddit accounts** (A and B).
7. Use **Run court clock now** to exercise the post, seal, and result path without waiting for 12:00 or 00:00.
8. Use **Force yesterday's verdict** to exercise result computation and announcement for the previous sessions.
9. Paste the verified post URL into this file and `README.md` (update docs).
10. Push the repo to a **public GitHub repository** (see the manual steps in the audit report) and paste that URL here.
11. Before submitting: keep the upload private, re-run the local checks, and submit on **Devpost before December 8, 2026, 6:00 PM PST** (re-check the live Devpost page for the deadline and required assets).

## Test checklist (2 Reddit accounts A/B)

**Session open (posting + W/L together)**

- [ ] A posts one meme; the on-record state appears.
- [ ] A tries to post again; it edits the same meme instead of creating a second one.
- [ ] A opens the gallery; A cannot react to their own meme.
- [ ] B reacts W to A's meme; the W count increases.
- [ ] B clicks W again; the reaction is removed and the count returns.
- [ ] B clicks L, then W; the reaction switches and only one is current.
- [ ] B reacts to several memes; multiple reactions are allowed.
- [ ] A edits and withdraws before the seal; a new post is accepted.

**Seal and result**

- [ ] At 11:58 or 23:58 UTC (or by forcing the clock), posting and W/L are rejected for both accounts.
- [ ] At the session result time (Day: 12:00 UTC; Night: 00:00 UTC), the result appears with the winning meme, reactions, judge quip, and top entries.
- [ ] If the leaders tie, the 30m -> 15m -> 1m runoff appears, then fewer L decides.
- [ ] The next session opens immediately after each seal (Day -> Night at 12:00; Night -> Day at 00:00).

**Certificates and sharing**

- [ ] A certificate appears for A only after a **new** result is computed.
- [ ] An older stored result with no archive entry does not produce a backfilled certificate.
- [ ] The certificate shows the winning meme image and caption, username, rank #1 for the champion, W/L/net, competition period, and the OFFICIAL MEMEJURY CHAMPION seal.
- [ ] "Download PNG" generates the A4 landscape PNG, uploads it through `/api/exhibit/upload`, and shows the hosted-image open link.
- [ ] "Share to other apps" uses native file share when available, otherwise downloads the PNG.
- [ ] No "Share to Reddit" control appears in the certificate, verdict, badge, result, profile, or gallery share menu.
- [ ] No certificate appears as a new post in the feed.

**Reddit features**

- [ ] The scheduler creates a custom post for each session.
- [ ] The seal comment posts at the session close.
- [ ] The result comment posts and is stickied; if sticky fails, it still posts.
- [ ] Champion, streak, and Monday weekly flair are attempted (best-effort).
- [ ] Result/meme/badge/verdict external share opens the native share sheet or copies text; no Reddit-share control appears.
- [ ] Subscribe works; the button reports an error instead of pretending success when it fails.
- [ ] Reports validate reasons; 3 unique reports auto-hide a meme; Clerk's Exhibits cannot be reported.

**Identity, media, and theme**

- [ ] The username comes from Reddit automatically; there is no manual username entry.
- [ ] A Reddit-hosted image URL attaches and renders; a non-Reddit host is rejected.
- [ ] **Choose from device** reads a PNG/JPEG/WEBP/GIF, uploads via the data-URL media.upload path, previews, and submits. (Local browser verified; test the Reddit in-app file picker live.)
- [ ] A full Reddit post URL with /comments/<postId>/ resolves to its image; a /s/ share link is rejected. (Live Reddit API test required.)
- [ ] The visual theme follows the viewer's local day/night; the session schedule stays UTC.

## Known limitations and submission caveats

- **No live Reddit verification yet.** Everything platform-side requires moderator auth, upload, install, and playtest.
- **No backend Hall of Fame.** The Hall of Fame is a local/preview view only; there is no server-persisted Hall of Fame backend in this release.
- **No 1M-feed / scale claim.** The gallery sort is session-scale; pagination is future work. This submission does not claim a 1,000,000-item feed.
- **No PDF.** Certificates export only as an A4 landscape PNG (Canvas 2D); no PDF is generated.
- **Certificate image hosting must be verified live.** The client uploads the PNG data URL to `/api/exhibit/upload` and opens the returned hosted image. The local preview returns a data URL; Reddit media re-hosting and the webview save/long-press flow still need a live playtest.
- **Certificate sharing is external/download only.** The Reddit-share control was removed; only "Share to other apps" (native share) and "Download PNG" remain.
- **Local image upload is verified in the local browser** via file input -> data URL -> media.upload. The client and server both accept PNG/JPEG/WEBP/GIF up to 20 MB, and `resolveImage()` enforces the same cap. The Reddit in-app file picker still needs live mobile/desktop verification; the Reddit-hosted image URL fallback remains. No raw bytes are stored by the app.
- **The Exhibit Library picker was removed.** Clerk's Exhibits and the 16 sticker assets remain house content.
- **The certificate archive starts at the next computed result.** Old stored results are not backfilled.
- **The public "5 L cancels 1 W" claim was removed.** `weightedNetScore` remains in the scoring module and must be verified in a live playtest; this submission does not claim the old rule.
- **Session result timing.** The Day Session result is published at 12:00 UTC and the Night Session result at 00:00 UTC, each after a two-minute seal.
- **After-result moderation is best-effort for scoring.** It hides the meme and adjusts the daily board without recomputing an already-stored result.
- **Scheduler lag is possible.** The clock runs every two minutes, so posts, comments, and results can lag by one tick.
- **Daily Court only.** Quick Trial, Caption Battle, Random Word, Special Events, and the Community Case builder are not shipped.
- **Screenshots are local previews**, not live activity.
- **Reddit post import is URL-only.** Only canonical/embed-style post URLs with `/comments/<postId>/` are supported; `/s/` share links are rejected. Deletion of the source post does not automatically clean up the stored media URL.
- **Demo video, frames, preview logs, and one-off audit scripts were removed.** The local preview harness and `LocalPreview` identity remain; the preview script regenerates gitignored logs/PIDs under `demo/`.
- **Keep the app private.** The demo post is public because it lives in the test subreddit, not because the app is published.

## License

BSD-3-Clause. See `LICENSE` in the repository. (No MIT.)