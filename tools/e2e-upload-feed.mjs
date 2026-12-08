import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4173';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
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

async function waitFor(description, fn, timeout = 10000) {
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
    await new Promise((resolveSleep) => setTimeout(resolveSleep, 100));
  }
  throw new Error(
    `Timed out waiting for ${description}${
      lastError instanceof Error ? `: ${lastError.message}` : ''
    }`
  );
}

async function ensurePreview() {
  if (await health()) {
    return null;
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
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await health()) {
      return child;
    }
    await new Promise((resolveSleep) => setTimeout(resolveSleep, 300));
  }
  child.kill();
  throw new Error('Local preview did not become healthy on port 4173.');
}

const consoleErrors = [];
const pageErrors = [];
let browser = null;
let page = null;
let previewChild = null;

try {
  previewChild = await ensurePreview();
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

  await page.goto(`${BASE}/game.html?screen=court`, {
    waitUntil: 'domcontentloaded',
  });

  const composerBar = page.getByTestId('composer-bar');
  await waitFor('composer bar', () => composerBar.isVisible());
  await composerBar.click();
  await waitFor('composer modal', () =>
    page.getByTestId('composer-modal').isVisible()
  );
  const textarea = page.locator('textarea').first();
  await waitFor('composer textarea', () => textarea.isVisible());

  const textOnlyWarning = page.getByText('Write at least 2 characters to post.', {
    exact: true,
  });
  await waitFor('text-only warning', () => textOnlyWarning.isVisible());

  await page.locator('input[type=file]').setInputFiles({
    name: 'real-e2e.png',
    mimeType: 'image/png',
    buffer: PNG,
  });

  await waitFor('uploaded image preview', () =>
    page.locator('.mc-editor__image-preview-img').isVisible()
  );

  const warning = page.getByText(
    'Add a caption \u2014 an image alone cannot be posted.',
    { exact: true }
  );
  await waitFor('empty-caption warning', () => warning.isVisible());
  const warningText = await warning.textContent();
  const rightsHint = page.getByText(
    'Check the image-rights box to enable posting.',
    { exact: true }
  );
  assert(await rightsHint.isVisible(), 'Image rights hint is missing.');

  const submitButton = page.getByRole('button', {
    name: /^(Post the meme|Update my meme)$/,
  });
  assert(
    await submitButton.isDisabled(),
    'Submit should be disabled while the caption is empty.'
  );

  const memeText = `Dedicated E2E docket ${Date.now()} - the evidence is a pixel.`;
  await textarea.fill(memeText);
  await waitFor('empty-caption warning to clear', async () => {
    return (await warning.count()) === 0;
  });

  const rightsBox = page.locator('.mc-editor__rights input[type=checkbox]');
  await rightsBox.check();
  await waitFor('enabled submit', () => submitButton.isEnabled());
  await submitButton.click();

  await waitFor('composer modal to close after submit', async () =>
    (await page.getByTestId('composer-modal').count()) === 0
  );
  await waitFor('composer on-record status', () =>
    page.locator('[data-testid="composer-bar"].mc-composer--record').isVisible()
  );

  const ownCard = page.locator('.mc-vote-card--own').first();
  await waitFor('own meme card in the feed', () => ownCard.isVisible());

  const cards = page.locator('.mc-gallery__list .mc-vote-card');
  await waitFor('feed cards', async () => (await cards.count()) >= 2);
  const cardCount = await cards.count();
  const cardClasses = [];
  for (let index = 0; index < cardCount; index += 1) {
    cardClasses.push((await cards.nth(index).getAttribute('class')) ?? '');
  }
  assert(
    cardClasses[0]?.includes('mc-vote-card--own') === true,
    `Own meme is not the first feed card (position 1 of ${cardCount}).`
  );
  assert(
    (await page.locator('.mc-vote-card--own').count()) === 1,
    'The feed should contain exactly one own meme card.'
  );
  const clerkPositions = [];
  for (let index = 0; index < cardCount; index += 1) {
    if (cardClasses[index]?.includes('mc-vote-card--clerk') === true) {
      clerkPositions.push(index + 1);
    }
  }
  assert(clerkPositions.length > 0, 'The feed is missing Clerk exhibits.');
  assert(
    cardClasses.slice(1).every((value) => value.includes('mc-vote-card--clerk')),
    `Clerk exhibits are not at the end of the feed (positions ${clerkPositions.join(
      ', '
    )} of ${cardCount}).`
  );

  const ownImage = page.locator('.mc-vote-card--own img.mc-vote-card__image').first();
  assert(await ownImage.isVisible(), 'The posted image is not visible in the feed.');
  const imageSrc = (await ownImage.getAttribute('src')) ?? '';
  assert(
    imageSrc.startsWith('data:image/png;base64,') ||
      imageSrc.startsWith('https://'),
    `Feed image src is not a safe data/https URL: ${imageSrc.slice(0, 40)}`
  );

  const ownW = ownCard.locator('button.mc-react--w');
  const ownL = ownCard.locator('button.mc-react--l');
  assert(await ownW.isDisabled(), 'Own W button should be disabled.');
  assert(await ownL.isDisabled(), 'Own L button should be disabled.');
  const ownReason = 'You cannot react to your own meme.';
  assert(
    (await ownW.getAttribute('title')) === ownReason,
    `Own W disabled reason was ${String(await ownW.getAttribute('title'))}.`
  );
  assert(
    (await ownL.getAttribute('title')) === ownReason,
    `Own L disabled reason was ${String(await ownL.getAttribute('title'))}.`
  );

  const clerkW = page.locator('.mc-vote-card--clerk button.mc-react--w').first();
  assert(
    await clerkW.isEnabled(),
    'Other (house) feed content should remain reactable.'
  );

  const seedResponse = await fetch(`${BASE}/api/preview/seed-others`, {
    method: 'POST',
  });
  assert(
    seedResponse.ok,
    'Could not seed two other-player memes for the hot-feed check.'
  );
  const seeded = await seedResponse.json();
  assert(
    Array.isArray(seeded.captionIds) && seeded.captionIds.length === 2,
    'The preview seed did not return two caption ids.'
  );

  await page.reload({ waitUntil: 'domcontentloaded' });
  const seededCards = page.locator('.mc-gallery__list .mc-vote-card');
  await waitFor('seeded feed cards', async () => (await seededCards.count()) >= 7);
  const seededCount = await seededCards.count();
  const seededClasses = [];
  const seededTexts = [];
  for (let index = 0; index < seededCount; index += 1) {
    seededClasses.push((await seededCards.nth(index).getAttribute('class')) ?? '');
    seededTexts.push(
      (await seededCards.nth(index).locator('.mc-vote-card__text').innerText()).trim()
    );
  }
  assert(
    seededClasses[0]?.includes('mc-vote-card--own') === true,
    `Own meme is not the first seeded feed card (1 of ${seededCount}).`
  );
  const hotIndex = seededTexts.findIndex(
    (text) => text === 'Hot docket: the evidence is still warm.'
  );
  const coldIndex = seededTexts.findIndex(
    (text) => text === 'Cold docket: the evidence has gone stale.'
  );
  assert(
    hotIndex > 0 && coldIndex > 0,
    'The two seeded other-player memes are missing from the feed.'
  );
  assert(
    hotIndex < coldIndex,
    `Higher hot score is not before lower (hot ${hotIndex + 1}, cold ${
      coldIndex + 1
    }).`
  );
  const seededClerkPositions = [];
  for (let index = 0; index < seededCount; index += 1) {
    if (seededClasses[index]?.includes('mc-vote-card--clerk') === true) {
      seededClerkPositions.push(index + 1);
    }
  }
  assert(
    seededClerkPositions.length > 0,
    'Clerk exhibits disappeared after seeding.'
  );
  assert(
    seededClerkPositions[0] === seededCount - seededClerkPositions.length + 1,
    `Clerk exhibits are not the stable tail of the seeded feed (positions ${seededClerkPositions.join(
      ', '
    )} of ${seededCount}).`
  );

  assert(
    (await page.locator('.mc-toast--error').count()) === 0,
    'An error toast appeared after posting.'
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await new Promise((resolveSleep) => setTimeout(resolveSleep, 400));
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

  console.log('E2E PASS');
  console.log(
    JSON.stringify(
      {
        warningText,
        feedImageSrcPrefix: imageSrc.slice(0, 30),
        ownCardPosition: `1 of ${cardCount} (first)`,
        clerkPositions: `${clerkPositions.join(', ')} of ${cardCount}`,
        seededFeed: {
          cardCount: seededCount,
          ownFirst: true,
          hotIndex: hotIndex + 1,
          coldIndex: coldIndex + 1,
          clerkPositions: `${seededClerkPositions.join(', ')} of ${seededCount}`,
        },
        ownWlDisabled: true,
        ownWlReason: ownReason,
        errorToasts: 0,
        mobile,
        consoleErrors: 0,
        pageErrors: 0,
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(
    `E2E FAIL: ${error instanceof Error ? error.message : String(error)}`
  );
  if (page !== null) {
    try {
      await page.screenshot({
        path: resolve(ROOT, 'screenshots', `e2e-failure-${Date.now()}.png`),
        fullPage: true,
      });
    } catch {
      // Ignore screenshot failures.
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