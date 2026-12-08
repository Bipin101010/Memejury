import { execFileSync, spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4173';
const SCREENSHOT_DIR = resolve(ROOT, 'screenshots');

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function getJson(path) {
  const response = await fetch(`${BASE}${path}`, {
    signal: AbortSignal.timeout(4000),
  });
  assert(response.ok, `Preview API ${path} returned ${response.status}.`);
  return response.json();
}

async function health() {
  try {
    const response = await fetch(`${BASE}/api/health`, {
      signal: AbortSignal.timeout(2000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function listenerPidOnPort(port) {
  if (process.platform !== 'win32') {
    return null;
  }
  try {
    const output = execFileSync('netstat', ['-ano', '-p', 'tcp'], {
      encoding: 'utf8',
    });
    for (const line of output.split(/\r?\n/)) {
      if (!line.includes(`:${port}`) || !/LISTENING/i.test(line)) {
        continue;
      }
      const match = line.match(/LISTENING\s+(\d+)/i);
      if (match?.[1] !== undefined) {
        return Number(match[1]);
      }
    }
  } catch {
    // Fall through and let the spawn attempt report any port conflict.
  }
  return null;
}

async function stopStalePreview() {
  const pid = listenerPidOnPort(4173);
  if (pid === null) {
    return;
  }
  try {
    process.kill(pid);
  } catch {
    return;
  }
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (!(await health())) {
      return;
    }
    await sleep(200);
  }
}

async function ensurePreview() {
  if (process.env.SMOKE_REUSE_PREVIEW === '1' && (await health())) {
    return null;
  }
  await stopStalePreview();
  if (await health()) {
    throw new Error(
      'Port 4173 still has a healthy preview that could not be restarted. Stop it and rerun.'
    );
  }
  const child = spawn(
    process.execPath,
    ['--experimental-strip-types', 'tools/preview-server.ts'],
    {
      cwd: ROOT,
      env: { ...process.env, PREVIEW_SESSION: 'day', PORT: '4173' },
      stdio: 'ignore',
      windowsHide: true,
    }
  );
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await health()) {
      return child;
    }
    await sleep(300);
  }
  child.kill();
  throw new Error('Local preview did not become healthy on port 4173.');
}

async function waitFor(description, fn, timeout = 8000) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      if (value) {
        return value;
      }
    } catch (error) {
      lastError = error;
    }
    await sleep(100);
  }
  throw new Error(
    `Timed out waiting for ${description}${
      lastError instanceof Error ? `: ${lastError.message}` : ''
    }`
  );
}

async function countText(locator) {
  const raw = await locator.textContent();
  const parsed = Number((raw ?? '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

async function assertHonestPreviewData() {
  const init = await getJson('/api/init');
  assert(init.type === 'init', 'Preview init payload is missing its type.');
  assert(
    init.username === 'LocalPreview',
    `Preview viewer should be the neutral LocalPreview harness identity, got ${String(
      init.username
    )}.`
  );
  assert(
    typeof init.userId === 'string' &&
      init.userId.toLowerCase().includes('localpreview'),
    `Preview viewer id should be a harness identity, got ${String(
      init.userId
    )}.`
  );

  const caseView = await getJson('/api/case');
  const player = caseView.player;
  assert(player !== undefined && player !== null, 'Preview player is missing.');
  assert(player.xp === 0, `Preview player XP should be 0, got ${player.xp}.`);
  assert(
    player.wins === 0,
    `Preview player wins should be 0, got ${player.wins}.`
  );
  assert(
    player.submissions === 0,
    `Preview player submissions should be 0, got ${player.submissions}.`
  );
  assert(
    (player.aura ?? 0) === 0,
    `Preview player aura should be 0, got ${String(player.aura)}.`
  );
  assert(
    player.streak === 0,
    `Preview player streak should be 0, got ${player.streak}.`
  );
  assert(
    Array.isArray(player.achievements) && player.achievements.length === 0,
    'Preview player should not have achievements.'
  );
  assert(
    player.todayRank === null,
    `Preview player should be unranked, got ${String(player.todayRank)}.`
  );
  assert(
    caseView.totalVotes === 0,
    `Preview case votes should be 0, got ${caseView.totalVotes}.`
  );
  assert(
    caseView.hasVoted === false,
    'Preview viewer should not start with votes.'
  );

  const ballot = caseView.ballot ?? [];
  assert(
    ballot.length > 0,
    'Clerk exhibits are missing from the preview ballot.'
  );
  assert(
    ballot.every((caption) => caption.isClerk === true),
    'The preview ballot should only contain Clerk exhibits.'
  );
  assert(
    ballot.every((caption) => (caption.votes ?? 0) === 0),
    'Clerk exhibits should start at 0 W/L.'
  );

  if (caseView.previous !== null) {
    const previous = caseView.previous.verdict;
    assert(
      previous === null ||
        (previous.status !== 'computed' &&
          previous.champion === undefined &&
          previous.totalVotes === 0 &&
          previous.top.length === 0),
      'Previous verdict should be empty, not fabricated.'
    );
  }

  const verdict = await getJson('/api/verdict');
  assert(
    verdict.status === 'pending' || verdict.status === 'empty',
    `Preview verdict should be pending or empty, got ${String(verdict.status)}.`
  );
  assert(
    verdict.champion === undefined,
    'Preview verdict should not fabricate a champion.'
  );
  assert(
    Array.isArray(verdict.top) && verdict.top.length === 0,
    'Preview verdict should not fabricate a top list.'
  );
  assert(
    verdict.totalVotes === 0,
    `Preview verdict votes should be 0, got ${verdict.totalVotes}.`
  );

  const leaderboard = await getJson('/api/leaderboard?board=daily');
  assert(
    Array.isArray(leaderboard.rows) && leaderboard.rows.length === 0,
    'Preview leaderboard should not contain rows.'
  );
  assert(
    leaderboard.you === null || leaderboard.you === undefined,
    'Preview viewer should not appear on the leaderboard.'
  );

  const profile = await getJson('/api/profile');
  assert(
    profile.player.userId === player.userId,
    'Preview profile viewer does not match the case viewer.'
  );
  assert(
    Array.isArray(profile.history) && profile.history.length === 0,
    'Preview profile history should be empty.'
  );

  const certificates = await getJson('/api/certificates');
  assert(
    Array.isArray(certificates.certificates) &&
      certificates.certificates.length === 0,
    'Preview certificates should be empty.'
  );

  const gallery = await getJson('/api/gallery');
  assert(
    gallery.captions.length > 0,
    'Preview gallery is missing Clerk exhibits.'
  );
  assert(
    gallery.captions.every((caption) => caption.isClerk === true),
    'Preview gallery should only contain Clerk exhibits before any submission.'
  );
  assert(
    gallery.totalVotes === 0,
    `Preview gallery votes should be 0, got ${gallery.totalVotes}.`
  );
  if (gallery.tallies !== undefined) {
    assert(
      Object.values(gallery.tallies).every((value) => value === 0),
      'Preview gallery tallies should all be 0.'
    );
  }
}

const consoleErrors = [];
const pageErrors = [];
const shareRequests = [];
let browser = null;
let page = null;
let previewChild = null;
let failureScreenshot = null;

try {
  await mkdir(SCREENSHOT_DIR, { recursive: true });
  previewChild = await ensurePreview();
  await assertHonestPreviewData();

  browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !request.url().endsWith('/api/share')) {
      return;
    }
    const payload = request.postData();
    if (payload === null) {
      return;
    }
    try {
      shareRequests.push(JSON.parse(payload));
    } catch {
      // Ignore malformed share payloads captured from the page.
    }
  });

  await page.goto(`${BASE}/game.html?screen=court`, {
    waitUntil: 'domcontentloaded',
  });

  await waitFor('court header', () =>
    page.locator('.mc-header__name').isVisible()
  );
  assert(
    await page.getByText('MEMEJURY', { exact: true }).first().isVisible(),
    'Header brand is missing.'
  );

  const hallPanel = page.locator('.mc-hall');
  const hallOpen = await hallPanel
    .waitFor({ state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  if (hallOpen) {
    await page
      .getByRole('button', { name: 'Dismiss Hall of Fame reveal' })
      .click();
    await waitFor('Hall of Fame reveal dismissed', async () =>
      (await hallPanel.count()) === 0
    );
  }

  const composerBar = page.getByTestId('composer-bar');
  assert(await composerBar.isVisible(), 'Composer bar is missing.');
  await composerBar.click();
  await waitFor('composer modal', () =>
    page.getByTestId('composer-modal').isVisible()
  );
  assert(
    await page.getByRole('heading', { name: 'Post the meme' }).isVisible(),
    'Composer heading is missing from the modal.'
  );
  assert(
    await page.getByRole('heading', { name: /Today.s memes/ }).isVisible(),
    'Gallery heading is missing.'
  );
  assert(
    (await page.getByText('Exhibit Library').count()) === 0,
    'Exhibit Library should not appear in the composer.'
  );
  assert(
    (await page.getByText('Add an optional exhibit').count()) === 0,
    'Optional exhibit copy should not appear in the composer.'
  );
  await page.getByRole('button', { name: 'Close composer' }).click();
  await waitFor('composer modal to close', async () =>
    (await page.getByTestId('composer-modal').count()) === 0
  );

  assert(
    await page.getByText('Previous session', { exact: true }).isVisible(),
    'Previous session label is missing.'
  );
  assert(
    (await page.locator('.mc-gallery--live').count()) === 1,
    'The live gallery is not marked as live.'
  );
  const liveLabel = (
    await page.locator('.mc-gallery__live').innerText()
  ).toLowerCase();
  assert(
    liveLabel.includes('the jury is reacting'),
    `The live gallery label is missing its reaction copy: ${liveLabel}`
  );
  assert(
    await page.getByRole('heading', { name: 'Your votes' }).isVisible(),
    'Your votes card is missing from the live docket.'
  );
  assert(
    await page
      .getByText('The court heard only from its Clerk today.', { exact: true })
      .isVisible(),
    'The previous session should show its empty state.'
  );
  assert(
    (await page.getByRole('button', { name: 'View verdict' }).count()) === 0,
    'An empty previous session should not offer a verdict ceremony.'
  );

  const clerkCard = page.locator('.mc-vote-card--clerk').first();
  await waitFor('a reactable Clerk exhibit', async () => {
    return (await clerkCard.count()) === 1;
  });

  const clerkLabel = (await clerkCard.getAttribute('aria-label')) ?? '';
  assert(
    clerkLabel.includes('Clerk'),
    `The reactable card is not a Clerk exhibit: ${clerkLabel}`
  );
  const houseBadge = (
    await clerkCard.locator('.mc-badge--clerk').innerText()
  ).toLowerCase();
  assert(
    houseBadge.includes('house content'),
    `The Clerk exhibit is not labeled house content: ${houseBadge}`
  );

  const wButton = clerkCard.locator('button.mc-react--w');
  const lButton = clerkCard.locator('button.mc-react--l');
  const wCount = wButton.locator('.mc-react__count');
  const lCount = lButton.locator('.mc-react__count');

  const wBase = await countText(wCount);
  const lBase = await countText(lCount);

  await wButton.click();
  await waitFor(
    'W recorded on the Clerk exhibit',
    async () =>
      (await wButton.getAttribute('aria-pressed')) === 'true' &&
      (await countText(wCount)) === wBase + 1
  );

  await wButton.click();
  await waitFor(
    'W removed from the Clerk exhibit',
    async () =>
      (await wButton.getAttribute('aria-pressed')) === 'false' &&
      (await countText(wCount)) === wBase
  );

  await lButton.click();
  await waitFor(
    'L recorded on the Clerk exhibit',
    async () =>
      (await lButton.getAttribute('aria-pressed')) === 'true' &&
      (await countText(lCount)) === lBase + 1
  );

  await wButton.click();
  await waitFor(
    'switch the Clerk exhibit to W',
    async () =>
      (await wButton.getAttribute('aria-pressed')) === 'true' &&
      (await lButton.getAttribute('aria-pressed')) === 'false' &&
      (await countText(wCount)) === wBase + 1 &&
      (await countText(lCount)) === lBase
  );

  await lButton.click();
  await waitFor(
    'switch the Clerk exhibit back to L',
    async () =>
      (await lButton.getAttribute('aria-pressed')) === 'true' &&
      (await wButton.getAttribute('aria-pressed')) === 'false' &&
      (await countText(lCount)) === lBase + 1 &&
      (await countText(wCount)) === wBase
  );

  await waitFor('your votes reaction row', () =>
    page.locator('.mc-your-votes__item').first().isVisible()
  );
  const yourVotesRow = page.locator('.mc-your-votes__item').first();
  const yourVotesText = (await yourVotesRow.innerText()).toLowerCase();
  assert(
    yourVotesText.includes('your l'),
    `Your votes card did not show the L reaction: ${yourVotesText}`
  );
  assert(
    yourVotesText.includes('house content'),
    `Your votes card did not label the Clerk exhibit as house content: ${yourVotesText}`
  );
  const houseRank = yourVotesRow.locator('.mc-your-votes__rank--house');
  assert(
    (await houseRank.innerText()).trim() === 'HC',
    'Your votes card did not mark the Clerk exhibit with its house-content rank.'
  );
  assert(
    ((await houseRank.getAttribute('aria-label')) ?? '')
      .toLowerCase()
      .includes('unranked house content'),
    'Your votes card did not mark the Clerk exhibit as unranked house content.'
  );

  await lButton.click();
  await waitFor(
    'L removed from the Clerk exhibit',
    async () =>
      (await lButton.getAttribute('aria-pressed')) === 'false' &&
      (await countText(lCount)) === lBase
  );
  await waitFor('empty your votes state', () =>
    page.getByText(/haven.t given a W or L yet/).isVisible()
  );

  await composerBar.click();
  await waitFor('composer modal', () =>
    page.getByTestId('composer-modal').isVisible()
  );
  const textarea = page.locator('textarea').first();
  await waitFor('meme textarea', () => textarea.isVisible());
  const memeText =
    `Smoke docket ${Date.now()} — the vibes object, your honor.`.slice(0, 220);
  await page
    .getByLabel('Image (optional)')
    .fill('https://i.redd.it/preview-smoke.png');
  const attachImageButton = page.getByRole('button', {
    name: 'Attach image URL',
  });
  await attachImageButton.evaluate((element) => {
    element.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(250);
  await attachImageButton.click();
  await waitFor('image preview', () =>
    page.locator('.mc-editor__image-preview-img').isVisible()
  );
  await textarea.fill(memeText);
  await page.locator('.mc-editor__rights input[type=checkbox]').check();
  const submitButton = page.getByRole('button', {
    name: /^(Post the meme|Update my meme)$/,
  });
  await waitFor('submit button', () => submitButton.isEnabled());
  await submitButton.click();
  await waitFor('composer modal to close after submit', async () =>
    (await page.getByTestId('composer-modal').count()) === 0
  );
  await waitFor('composer on-record status', () =>
    page.locator('[data-testid="composer-bar"].mc-composer--record').isVisible()
  );
  await composerBar.click();
  await waitFor('on-record editor', () =>
    page
      .getByRole('heading', { name: 'Your meme is on the record' })
      .isVisible()
  );
  assert(
    await page.locator('.mc-editor__record-img').isVisible(),
    'The attached image did not reach the on-record view.'
  );
  await page.getByRole('button', { name: 'Close composer' }).click();
  await waitFor('composer modal to close', async () =>
    (await page.getByTestId('composer-modal').count()) === 0
  );

  const ownCard = page.locator('.mc-vote-card--own').first();
  await waitFor('own meme card', () => ownCard.isVisible());
  await ownCard.getByRole('button', { name: /Share my meme/i }).click();
  await ownCard.getByRole('button', { name: 'Share to other apps' }).click();
  await waitFor('meme share request', () =>
    shareRequests.some(
      (payload) =>
        payload.kind === 'meme' && typeof payload.captionId === 'string'
    )
  );
  const memeShare = shareRequests
    .filter((payload) => payload.kind === 'meme')
    .pop();
  assert(
    memeShare !== undefined &&
      typeof memeShare.captionId === 'string' &&
      memeShare.captionId.length > 0,
    'Meme share request did not include a caption id.'
  );
  assert(
    memeShare.channel === 'external',
    `Meme share channel was unexpected: ${String(memeShare.channel)}`
  );

  await page.getByRole('button', { name: 'Leaders', exact: true }).click();
  await waitFor('leaders screen', () =>
    page.getByRole('heading', { name: 'The Supreme Court' }).isVisible()
  );
  await waitFor('empty leaderboard state', () =>
    page
      .getByText('No defendants yet. The first caption sets the tone.')
      .isVisible()
  );
  assert(
    (await page.locator('.mc-lb__row').count()) === 0,
    'The preview leaderboard should not render any rows.'
  );
  assert(
    (await page.getByText('Your standing').count()) === 0,
    'The preview viewer should not have a pinned leaderboard standing.'
  );

  await page.getByRole('button', { name: 'You', exact: true }).click();
  await waitFor('you screen', () =>
    page.getByRole('heading', { name: /^u\// }).isVisible()
  );

  const stats = await page.locator('.mc-profile__stat').evaluateAll((nodes) => {
    const values = {};
    for (const node of nodes) {
      const label = node.querySelector('dt')?.textContent?.trim() ?? '';
      const value = node.querySelector('dd')?.textContent?.trim() ?? '';
      values[label] = value;
    }
    return values;
  });
  for (const label of [
    'XP',
    'Wins',
    'Submissions',
    'Votes received',
    'Days played',
    'Streak',
  ]) {
    assert(
      stats[label] === '0',
      `Preview profile ${label} should be 0, got ${String(stats[label])}.`
    );
  }
  assert(
    (await page
      .locator('.mc-achievement:not(.mc-achievement--locked)')
      .count()) === 0,
    'The preview profile should not show unlocked achievements.'
  );

  await waitFor('certificates section', () =>
    page.getByRole('heading', { name: 'My certificates' }).isVisible()
  );
  await waitFor('certificates empty state', () =>
    page.getByText(/No certificates yet/).isVisible()
  );
  assert(
    (await page.locator('.mc-cert-row').count()) === 0,
    'The preview profile should not render certificate rows.'
  );

  const historySummary = page
    .locator('summary')
    .filter({ hasText: 'Case history (0)' });
  await waitFor('empty history summary', () => historySummary.isVisible());
  await historySummary.click();
  await waitFor('empty history state', () =>
    page.getByText(/No cases on your record yet/).isVisible()
  );

  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await waitFor('court screen', () =>
    page.getByRole('heading', { name: /Today.s memes/ }).isVisible()
  );
  assert(
    (await page.getByRole('button', { name: 'View verdict' }).count()) === 0,
    'A completed real verdict should not be invented for the preview.'
  );
  assert(
    (await page.locator('.mc-cert-row').count()) === 0,
    'No certificate rows should exist in the preview.'
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(400);
  const mobile = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert(
    mobile.scrollWidth <= mobile.innerWidth + 1,
    `Mobile overflow: scrollWidth ${mobile.scrollWidth} > innerWidth ${mobile.innerWidth}`
  );

  assert(
    pageErrors.length === 0,
    `Uncaught page errors: ${pageErrors.join(' | ')}`
  );
  assert(
    consoleErrors.length === 0,
    `Console errors: ${consoleErrors.join(' | ')}`
  );

  console.log('SMOKE PASS');
  console.log(
    `Clerk exhibit W/L: W ${wBase}→add→remove, L ${lBase}→add→switch→switch→remove.`
  );
  console.log(
    'Your votes: the Clerk exhibit appeared as HC / unranked house content while reacted, then cleared.'
  );
  console.log(
    'Composer: the image URL went through the local upload stub and reached the on-record state.'
  );
  console.log(
    'Meme share: request carried kind=meme with a caption id (external share).'
  );
  console.log(
    'Leaderboard: honest empty state, no rows, and no pinned local viewer.'
  );
  console.log(
    'Profile: zero stats, empty certificates, empty case history, and no unlocked achievements.'
  );
  console.log(
    'Previous session: labeled empty; no verdict ceremony or certificate modal was opened.'
  );
  console.log(
    `Mobile: scrollWidth ${mobile.scrollWidth} at innerWidth ${mobile.innerWidth}.`
  );
  console.log('Console errors: none.');
  console.log('Page errors: none.');
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`SMOKE FAIL: ${message}`);
  if (page !== null) {
    failureScreenshot = resolve(
      SCREENSHOT_DIR,
      `smoke-failure-${Date.now()}.png`
    );
    try {
      await page.screenshot({ path: failureScreenshot, fullPage: true });
      console.error(`Failure screenshot: ${failureScreenshot}`);
    } catch (screenshotError) {
      console.error(
        `Could not capture failure screenshot: ${
          screenshotError instanceof Error
            ? screenshotError.message
            : String(screenshotError)
        }`
      );
    }
  }
  if (pageErrors.length > 0) {
    console.error(`Page errors: ${pageErrors.join(' | ')}`);
  }
  if (consoleErrors.length > 0) {
    console.error(`Console errors: ${consoleErrors.join(' | ')}`);
  }
  process.exitCode = 1;
} finally {
  if (browser !== null) {
    await browser.close().catch(() => undefined);
  }
  if (previewChild !== null) {
    previewChild.kill();
  }
}
