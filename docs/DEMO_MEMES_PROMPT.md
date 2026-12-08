# MEMEJURY Demo Meme Prompt Pack

> Promotional and tutorial assets only. These memes are not imported by the game, the splash screen, the feed post, or the backend. They are for the README, the submission write-up, first-time visitors, and hackathon judges.

This pack is a copy-paste prompt kit for generating five original meme illustrations with an image model, plus the exact caption treatment used by the shipped PNGs. The five PNGs in `assets/demo-memes/` were **not** produced with an external AI or image API. They were hand-authored as SVG scenes and rendered locally with Playwright/Chromium. Use this document if you want to generate alternate art, or if a judge asks how the set was art-directed.

## What you get

| # | Difficulty | File | Title | Caption |
| --- | --- | --- | --- | --- |
| 01 | Easy | `assets/demo-memes/easy-first-try.png` | The First-Try Miracle | “When the code works on the first try / Don’t. Touch. Anything.” |
| 02 | Medium | `assets/demo-memes/medium-time-machine.png` | The Academic Time Machine | “I’ll study consistently / Sleep is for the weak… and also me.” |
| 03 | Hard | `assets/demo-memes/hard-productivity-paradox.png` | The Productivity Paradox | “Watching a 47-minute tutorial… / …so I can feel productive without doing the work.” |
| 04 | Impossible | `assets/demo-memes/impossible-router-lawsuit.png` | The Router’s Emotional Support Lawsuit | “The Wi-Fi disconnected because the router needed emotional space / …filed a formal complaint against Tuesday.” |
| 05 | Judge Special | `assets/demo-memes/judge-special-final-boss.png` | The Final Boss Has Entered the Chat | “This AI-powered ecosystem will revolutionize Reddit / …does the button work and is there a README?” |

All five are 1200 × 1200 PNGs. The same scenes work at 1200 × 900 (4:3) by widening the side margins; keep the top and bottom text safe zones.

## Read this first: the guardrails

1. **Original characters only.** No real people, no celebrity likenesses, no hackathon judges, no Reddit moderators, no public figures. The judge in #05 is a fictional character: dignified, funny, tired, never stupid or corrupt.
2. **No real logos or brand marks.** Do not render the Reddit logo, the Snoo, Devvit marks, GitHub marks, or any product logo. The word “Reddit” is allowed as plain text because the joke is about the platform the project runs on. Plain text is not a logo.
3. **No copied meme IP.** Do not use Doge, Pepe, Grumpy Cat, Distracted Boyfriend, This Is Fine, or any recognizable third-party meme image. Draw new blob creatures, new cats, new routers, new props.
4. **No photoreal generation is available in this repository.** The shipped assets are flat vector cartoons, not photoreal renders. If you use an external image model, treat its output as a draft: check hands, text, logos, and likenesses before shipping.
5. **Punch at the project, not at people.** The best joke is “we built a glorious ecosystem and forgot the README,” not “the judge is clueless.” Keep captions self-deprecating.
6. **No text inside the generated art.** Image models produce broken lettering. Generate a text-free illustration, then add the caption manually in the editor. The only optional in-scene words are tiny prop labels (“README.md”, “0 BYTES”, “TUESDAY”, “FREE THE PACKETS”); correct them by hand or replace them with shapes.

## Master prompt

Paste this style block first, then paste the per-meme scene prompt, then the negative prompt.

```text
Original 2D vector-cartoon editorial illustration in a warm courtroom-comedy style. Thick ink outlines, flat shapes with soft cel shading, slightly exaggerated cartoon proportions, friendly character acting, wide readable silhouettes. Palette: parchment cream, oxblood red, brass gold, deep teal, warm wood brown, against moody navy, charcoal, or plum backgrounds. Subtle halftone dot texture, light film grain, cinematic rim lighting, soft glow from screens, gentle vignette. Centered composition with clean top and bottom safe zones for meme text. Crisp vector edges, high resolution, square 1:1. No text, no lettering, no captions, no watermark, no signature, no logo, no brand mark, no real person, no celebrity likeness, no copyrighted character. Playful PG-13 comedy, never cruel.
```

### Typography overlay

Do this in an editor, not in the image model.

```text
Font: Impact, or Anton / Arial Black as a free fallback.
Case: ALL CAPS.
Fill: pure white (#FFFFFF).
Outline: near-black (#0A0706), 10–14 px at 1200 px wide.
Shadow: 0 7 px 3 px rgba(0,0,0,0.65).
Alignment: centered, two or three lines, 1.5 px letter spacing.
Placement: top safe zone and bottom safe zone only. Never cover a face or a key prop.
Size: 70–96 px at 1200 px wide. At 400 px preview, the smallest line should still be at least 18 px tall.
```

Recommended CSS/SVG text recipe:

```css
font-family: Impact, 'Arial Black', sans-serif;
font-weight: 900;
fill: #fff;
stroke: #0a0706;
stroke-width: 12;
paint-order: stroke fill;
stroke-linejoin: round;
letter-spacing: 1.5px;
text-anchor: middle;
```

### Negative prompt

```text
photorealistic, photographic, 3D render, glossy plastic, blurry, low resolution, jpeg artifacts, extra fingers, deformed hands, duplicate limbs, extra eyes, uncanny face, text, letters, caption, typography, watermark, signature, logo, brand mark, Reddit logo, Snoo, real person likeness, celebrity, politician, copyrighted character, hateful caricature, political imagery, NSFW, gore, weapons, clutter, cropped head, text over face, busy top margin, busy bottom margin
```

### Safe-area map

```text
1200 × 1200 canvas
Top text band:    y =    0–300
Art window:       y =  300–980
Bottom text band: y =  980–1200
Left/right margin: 60 px minimum for faces and props
```

For 1200 × 900, keep the same vertical bands. Widen the art window left and right instead of shrinking the text.

## Why the difficulty ramps up

The set is a tiny tutorial in visual comedy:

- **Easy** is one character, one prop cluster, one joke. The viewer gets it in one second.
- **Medium** adds a second timeline (asleep now vs. exam in three hours) and a dream bubble.
- **Hard** adds a split composition, two competing screens, and a character caught between them.
- **Impossible** adds a full courtroom cast, a legal gag, fire, and three simultaneous visual stories.
- **Judge Special** adds five screens, an exhausted protagonist, and a meta joke about the submission itself.

A judge can read the set as “these people understand pacing, escalation, and self-aware humor.”

## 01 — EASY — The First-Try Miracle

**Use it for:** the README hero image, the “what is this?” slide, the first social post.

**Caption**

```text
WHEN THE CODE WORKS
ON THE FIRST TRY

DON'T. TOUCH. ANYTHING.
```

**Design intent:** a 3:07 a.m. developer is lit by a green build-passed screen, both palms raised in a “stop” gesture, afraid to move. The monitor is behind them like a holy relic. The joke is reverence for a fragile working build.

**Scene prompt** (paste after the master style block)

```text
A tired developer in an oversized hoodie sits at a messy midnight desk, facing the viewer with both palms raised in a frantic “do not touch” gesture. Behind them, a huge monitor glows green with a giant circular checkmark and a terminal that reads “BUILD PASSED.” A tab strip shows a ridiculous pile of open tabs and the number 47. The developer’s face is lit green from the screen, with wide eyes, a sweat drop, and a tiny disbelieving grin. On the desk: a giant coffee mug with steam, a rubber duck, a sticky note that says “3:07 AM,” a small energy drink, and a keyboard covered by a yellow caution strip. A small “SHIP IT” poster hangs on the wall. Night-city window on the left. Backlit halo around the developer. Desk foreground, monitor midground, character center, clean top and bottom text bands. No text in the illustration except tiny prop labels.
```

**Must-have visual gags:** 47 tabs, caution tape over the keyboard, coffee steam, the green checkmark halo, the sweat drop, the rubber duck.

**Text-safe notes:** two lines at top, one line at bottom. Keep the checkmark above the head, not behind the caption.

**Alt text:** “A tired developer raises both hands away from a keyboard at 3 a.m. while a giant monitor glows with a passed build and 47 open tabs.”

## 02 — MEDIUM — The Academic Time Machine

**Use it for:** the “student life” slide, a relatable first-time-user post, a scheduling joke.

**Caption**

```text
I'LL STUDY
CONSISTENTLY

SLEEP IS FOR THE WEAK…
AND ALSO ME.
```

**Design intent:** a student is asleep face-down on an open textbook three hours before an exam. Time is visibly running away: a wing-shaped wall clock, flying calendar pages, an alarm clock, and a study plan where every day says “later.”

**Scene prompt** (paste after the master style block)

```text
A cozy dorm room at 3 a.m. A student in a hoodie is fast asleep with one cheek squished against an open textbook, eyes closed, peaceful and completely defeated. On the book: a pink sticky note that reads “EXAM 09:00” and “3 hrs…”, plus a highlighter. On the desk: a red alarm clock set to 3:00, a coffee mug, a stack of books, and a warm desk lamp. On the wall: a moonlit window with curtains, a study-plan poster where every day says “later,” and a round wall clock with tiny wings and motion arcs. Three calendar pages labeled MON, TUE, and WED fly through the air with motion trails. A small thought bubble with a tiny calendar floats near the student’s head. Warm amber lamp light against a plum night room, clean top and bottom text bands. No text in the illustration except tiny prop labels.
```

**Must-have visual gags:** the “later” study plan, the winged clock, the flying calendar pages, the exam sticky note, the 3:00 alarm.

**Text-safe notes:** two big lines at top, two lines at bottom. Keep the student’s face clear of the caption.

**Alt text:** “A student sleeps face-down on a textbook at 3 a.m. while an exam note, a winged clock, and flying calendar pages count down the hours.”

## 03 — HARD — The Productivity Paradox

**Use it for:** the “why this exists” slide, the hackathon pitch, a post about doomscrolling.

**Caption**

```text
WATCHING A 47-MINUTE
TUTORIAL…

…SO I CAN FEEL PRODUCTIVE
WITHOUT DOING THE WORK.
```

**Design intent:** a split-screen brain. The left half is cool blue productivity content; the right half is hot pink meme scrolling. The character sits on the seam, lit half blue and half pink, holding a phone and ignoring a laptop that is 3% through a 47-minute tutorial.

**Scene prompt** (paste after the master style block)

```text
A symmetrical split-screen room: the left half is cool blue and the right half is hot magenta, divided by a glowing seam. On the left, a monitor plays a slick productivity masterclass with a generic presenter, a rising chart, checked-off habits, and a progress bar that reads 01:24 / 47:00 at 3%. On the right, a giant phone shows an endless meme feed with three original blob characters, like counts, and floating hearts. In the center foreground, a glazed-eyed character in a hoodie sits on the seam, face half-lit blue and half-lit pink, holding the phone with one hand while a laptop on the left shows “03%.” Around them float empty checkboxes, a “STREAK: 0” badge, and a small trophy icon. Moody screen glow, clean top and bottom text bands, no real logos or app icons. No text in the illustration except tiny interface labels.
```

**Must-have visual gags:** the 3% progress bar, the 47:00 timestamp, the empty checkboxes, the STREAK: 0 badge, the split lighting on the face, the giant phone.

**Text-safe notes:** two lines at top, two lines at bottom. The split seam should run behind the character, not through the caption.

**Alt text:** “A glazed-eyed person sits between a blue productivity tutorial and a pink meme feed, holding a phone while a laptop shows 3% progress.”

## 04 — IMPOSSIBLE — The Router’s Emotional Support Lawsuit

**Use it for:** the “personality” slide, the case-file promo, the meme that gets screenshotted.

**Caption**

```text
THE WI-FI DISCONNECTED
BECAUSE THE ROUTER NEEDED
EMOTIONAL SPACE

…FILED A FORMAL COMPLAINT
AGAINST TUESDAY.
```

**Design intent:** a full courtroom comedy. A cat judge presides. A sad router floats on the witness stand with angel wings, a halo, and a tissue. A USB stick protests with a “FREE THE PACKETS” sign. A Tuesday calendar is on fire in the evidence box. The scales of justice weigh a router against a calendar. The formal complaint is right there on the bench.

**Scene prompt** (paste after the master style block)

```text
A warm wood-paneled courtroom comedy. An unimpressed orange tabby cat judge in a black robe and gold glasses sits behind a tall mahogany bench, raising a tiny brass gavel. On the bench: brass scales of justice with a miniature router on one side and a miniature calendar on the other, plus a paper labeled “FORMAL COMPLAINT v. TUESDAY.” In the left witness box, a sad white Wi-Fi router floats above the stand with little angel wings, a gold halo, drooping antennas, a single red LED, a tear, and a tissue. A speech bubble beside it says “I NEED SPACE.” In the center, a tiny USB-stick protester holds a cardboard sign that says “FREE THE PACKETS.” On the right, a Tuesday calendar burns in an evidence tray with orange flames, ash, and charred edges; a brass tag reads “EXHIBIT T.” Warm spotlights, brass highlights, clean top and bottom text bands. No real logos, no brand marks, no real people. No text in the illustration except the sign, the speech bubble, and tiny evidence labels.
```

**Must-have visual gags:** the cat judge, the winged router, “I NEED SPACE,” “FREE THE PACKETS,” the burning Tuesday calendar, the router-vs-calendar scales, the formal complaint.

**Text-safe notes:** three short lines at top, two lines at bottom. Keep the cat’s eyes and the router’s face between the bands. If the model mangles “FREE THE PACKETS,” rebuild the sign as a blank shape and add the text by hand.

**Alt text:** “A cat judge presides over a courtroom where a winged router asks for space, a USB stick protests with a sign, and a Tuesday calendar burns in the evidence box.”

## 05 — JUDGE SPECIAL — The Final Boss Has Entered the Chat

**Use it for:** the submission post, the judge-facing one-pager, the closing slide.

**Caption**

```text
THIS AI-POWERED ECOSYSTEM
WILL REVOLUTIONIZE REDDIT

…DOES THE BUTTON WORK
AND IS THERE A README?
```

**Design intent:** the exhausted but dignified final boss. Five monitors form a command-center arc: a README at 0 bytes, a “REVOLUTIONIZE REDDIT” pitch slide, a 404 button, a terminal, and an analytics chart going down. The judge sits at the desk with a coffee tower, a pitch deck, sticky notes, and two red buttons. The joke is entirely on the project: the grand vision is huge, the README is empty.

**Tone note:** this is a fictional judge character. Do not model a real person. Do not make the judge look foolish, corrupt, angry, or incompetent. The humor is “the judge is tired because the pitch is enormous and the basics are missing,” not “the judge doesn’t get it.”

**Scene prompt** (paste after the master style block)

```text
A dark command-center courtroom at night. An exhausted but dignified fictional judge in a black robe with gold trim and a white collar sits at a wooden desk, cheek resting on one hand, holding up a small red button with the other hand and squinting at it. Five monitors arc behind her: a center screen showing “README.md” and a giant “0 BYTES”; a left screen pitching “REVOLUTIONIZE REDDIT” with a rocket and a rising bar chart; a right screen showing “404 BUTTON NOT FOUND”; a far-left terminal running “npm run everything”; and a far-right analytics chart that goes up and then crashes. A “JUDGE PATIENCE 6%” meter sits under the right monitor. On the desk: a stacked coffee tower labeled FUEL and AGAIN, a pitch deck, sticky notes reading “README?” and “does it work,” a big red “SUBMIT?” button, and a gavel. Cool monitor glow on the judge’s face, warm desk light, clean top and bottom text bands. Original character, no real person, no logos, no brand marks. No text in the illustration except tiny interface and prop labels.
```

**Must-have visual gags:** five monitors, README 0 bytes, 404 button, the pitch deck, the coffee tower, the patience meter, the two red buttons, the “README?” sticky note.

**Text-safe notes:** two lines at top, two lines at bottom. Keep the judge’s glasses and the README monitor between the bands. The caption is long; if the line feels tight, reduce to 72 px before reducing the outline.

**Alt text:** “A dignified, exhausted judge sits at a desk with a coffee tower and five monitors, including a README at 0 bytes and a 404 button, while holding a red button.”

## Assembly recipe

For each meme:

1. Paste the **Master prompt**.
2. Paste the **Scene prompt**.
3. Paste the **Negative prompt**.
4. Generate at 1:1, 1200 × 1200 (or 4:3, 1200 × 900).
5. Pick the composition with the cleanest top and bottom negative space.
6. Remove any generated lettering; rebuild prop labels by hand if needed.
7. Overlay the caption with the typography recipe above.
8. Check the 400 px preview. If a line is hard to read, increase outline and size before adding more words.

## Copyright and platform checklist

- [ ] Original characters and props only.
- [ ] No real person, celebrity, moderator, or judge likeness.
- [ ] No Reddit logo, Snoo, Devvit mark, GitHub mark, or third-party brand mark.
- [ ] No copied meme template or copyrighted character.
- [ ] “Reddit” appears only as plain text in the caption, never as a logo.
- [ ] No photoreal generation is claimed. The shipped PNGs are local vector art.
- [ ] The joke targets the project’s own pitch, README, or habits, not a real person.
- [ ] No NSFW, gore, hateful caricature, or political imagery.

## QA checklist for the shipped PNGs

- [ ] 1200 × 1200 PNG, sRGB.
- [ ] Caption matches the copy in this document.
- [ ] White fill and black outline, Impact-style, all caps.
- [ ] Readable at 400 px wide.
- [ ] No text over a face.
- [ ] No clipped heads, hands, or props at the edges.
- [ ] Five files present in `assets/demo-memes/`.
- [ ] Not imported into the game, splash, feed, or backend.
- [ ] Regenerable from `tools/demo-memes/*.svg` with `node tools/generate-demo-memes.mjs`.

## Limitations

- The shipped set is **flat vector cartoon art**, not photoreal AI art. No photoreal text-to-image generation was available in this environment, and no external image API was called.
- The illustrations use the local system font Impact (with Arial Black fallback). If Impact is unavailable, the renderer falls back to Arial Black; the caption remains legible but the silhouette is less “classic meme.”
- The prompt pack is art direction, not a guarantee. External models may produce different compositions, extra fingers, broken prop text, or accidental logos. Review every output against the checklist above.
- These assets are promotional/tutorial only. They do not ship with the Devvit app and are not referenced by `src/`, `devvit.json`, or the feed.

## Regenerating the shipped PNGs

The source scenes are original SVG files in `tools/demo-memes/`. The renderer uses Playwright/Chromium and writes the final PNGs to `assets/demo-memes/`.

```bash
node tools/generate-demo-memes.mjs
node tools/generate-demo-memes.mjs --thumbs   # also writes 400 px QA thumbnails
```

No network calls, no image APIs, no third-party art assets.