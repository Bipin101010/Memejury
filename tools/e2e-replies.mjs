import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4173';
const CONTENT_POST_LIMIT_MESSAGE =
  'You can post up to 10 memes and replies combined per UTC day. Please try again tomorrow.';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const HOT_CAPTION_ID = 'preview-other-hot';
const COLD_CAPTION_ID = 'preview-other-cold';
const OWN_CAPTION_ID = 'preview-submission';
const HOT_TEXT = 'Hot docket: the evidence is still warm.';
const COLD_TEXT = 'Cold docket: the evidence has gone stale.';

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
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
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (await health()) {
      return child;
    }
    await sleep(300);
  }
  child.kill();
  throw new Error('Local preview did not become healthy on port 4173.');
}

async function postJson(path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const text = await response.text();
  let payload = null;
  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }
  return { response, payload };
}

async function getJson(path) {
  const response = await fetch(`${BASE}${path}`);
  assert(response.ok, `Preview API ${path} returned ${response.status}.`);
  return response.json();
}

async function resetPreview() {
  const { response, payload } = await postJson('/api/preview/reset', {});
  assert(
    response.ok,
    `Preview reset failed (${response.status}). Restart the preview so /api/preview/reset exists: ${JSON.stringify(
      payload
    )}`
  );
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
    await sleep(100);
  }
  throw new Error(
    `Timed out waiting for ${description}${
      lastError instanceof Error ? `: ${lastError.message}` : ''
    }`
  );
}

let browser = null;
let page = null;
let previewChild = null;

try {
  previewChild = await ensurePreview();
  await resetPreview();

  const captionText = `Reply E2E docket ${Date.now()} - the thread is the evidence.`;
  const caption = await postJson('/api/caption', { text: captionText });
  assert(caption.response.ok, 'Could not create the E2E caption.');
  assert(
    caption.payload?.entry?.id === OWN_CAPTION_ID,
    `Unexpected caption id: ${String(caption.payload?.entry?.id)}`
  );

  const seeded = await postJson('/api/preview/seed-others', {});
  assert(seeded.response.ok, 'Could not seed the other-player memes.');

  const initialPosts = await getJson('/api/preview/content-posts');
  assert(
    initialPosts.limit === 10 && initialPosts.used === 1,
    `Combined counter should be 1/10 after one caption, got ${String(
      initialPosts.used
    )}/${String(initialPosts.limit)}.`
  );

  browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') {
      return;
    }
    const text = message.text();
    if (text.includes('status of 429')) {
      return;
    }
    consoleErrors.push(text);
  });
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });

  await page.goto(`${BASE}/game.html?screen=court`, {
    waitUntil: 'domcontentloaded',
  });
  await waitFor('court composer', () =>
    page.getByTestId('composer-bar').isVisible()
  );

  const hallPanel = page.locator('.mc-hall');
  const hallOpen = await hallPanel
    .waitFor({ state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  if (hallOpen) {
    const hallClose = page.getByRole('button', {
      name: 'Dismiss Hall of Fame reveal',
    });
    if ((await hallClose.count()) > 0) {
      await hallClose.click();
    } else {
      await page.getByRole('button', { name: 'Enter Court' }).click();
    }
    await waitFor('Hall of Fame reveal dismissed', async () =>
      (await hallPanel.count()) === 0
    );
  }

  const ownCard = page.locator('.mc-vote-card--own').first();
  await waitFor('own meme card', () => ownCard.isVisible());
  const hotCard = page
    .locator('.mc-vote-card')
    .filter({ hasText: HOT_TEXT })
    .first();
  const coldCard = page
    .locator('.mc-vote-card')
    .filter({ hasText: COLD_TEXT })
    .first();
  await waitFor('seeded hot card', () => hotCard.isVisible());
  await waitFor('seeded cold card', () => coldCard.isVisible());

  await ownCard.locator('button.mc-reply-toggle').click();
  const ownThread = ownCard.locator('.mc-replies');
  await waitFor('own reply thread', () => ownThread.isVisible());
  const requirement = ownThread.getByText(
    'Text required. One reply per meme. 10 posts and replies combined per UTC day.',
    { exact: true }
  );
  assert(
    await requirement.isVisible(),
    'The reply form is missing the text-required and combined-limit guidance.'
  );
  const ownFileInput = ownThread.locator('input[type=file]');
  assert(
    (await ownFileInput.count()) === 1,
    'The reply form is missing its hidden device file input.'
  );
  assert(
    (await ownFileInput.getAttribute('accept')) ===
      'image/png,image/jpeg,image/webp,image/gif',
    'The reply file input accepts unexpected formats.'
  );
  assert(
    (await ownThread.getByText('Share to Reddit').count()) === 0,
    'Reply threads must not expose a Reddit share control.'
  );

  const ownText = `Text reply ${Date.now()} - sustained, counselor.`;
  await ownThread.locator('.mc-replies__input').fill(ownText);
  await ownThread.locator('.mc-replies__submit').click();
  await waitFor('text reply in the thread', () =>
    ownThread.getByText(ownText, { exact: true }).isVisible()
  );
  await waitFor('one-reply note', () =>
    ownThread
      .getByText('Your reply is in the thread. One reply per meme.', {
        exact: true,
      })
      .isVisible()
  );

  const ownStored = await getJson(
    `/api/replies?captionId=${encodeURIComponent(OWN_CAPTION_ID)}`
  );
  assert(ownStored.replies.length === 1, 'The text reply was not stored.');
  assert(
    ownStored.replies[0].text === ownText &&
      ownStored.replies[0].imageUrl === undefined,
    'The stored text reply has unexpected content.'
  );

  await hotCard.locator('button.mc-reply-toggle').click();
  const hotThread = hotCard.locator('.mc-replies');
  await waitFor('hot reply thread', () => hotThread.isVisible());
  const hotFileInput = hotThread.locator('input[type=file]');
  await hotFileInput.setInputFiles({
    name: 'reply-e2e.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await waitFor('reply image preview', () =>
    hotThread.locator('.mc-replies__image-preview-img').isVisible()
  );

  await hotThread.getByRole('button', { name: 'Remove image' }).click();
  await waitFor('reply image preview removed', async () =>
    (await hotThread.locator('.mc-replies__image-preview-img').count()) === 0
  );

  await hotFileInput.setInputFiles({
    name: 'reply-e2e.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await waitFor('reply image preview reattached', () =>
    hotThread.locator('.mc-replies__image-preview-img').isVisible()
  );
  const imageAlt = 'Reply E2E image alt';
  await hotThread.locator('.mc-replies__image-alt').fill(imageAlt);
  const hotText = `Image reply ${Date.now()} - the evidence is a pixel.`;
  await hotThread.locator('.mc-replies__input').fill(hotText);
  await hotThread.locator('.mc-replies__submit').click();

  await waitFor('image reply in the thread', () =>
    hotThread.getByText(hotText, { exact: true }).isVisible()
  );
  const renderedReplyImage = hotThread
    .locator(`img.mc-replies__image[alt="${imageAlt}"]`)
    .first();
  await waitFor('reply image rendered with alt', () =>
    renderedReplyImage.isVisible()
  );
  const renderedSrc = (await renderedReplyImage.getAttribute('src')) ?? '';
  assert(
    renderedSrc.startsWith('data:image/png;base64,') ||
      renderedSrc.startsWith('https://'),
    `Reply image src is not a safe data/https URL: ${renderedSrc.slice(0, 40)}`
  );

  const hotStored = await getJson(
    `/api/replies?captionId=${encodeURIComponent(HOT_CAPTION_ID)}`
  );
  assert(hotStored.replies.length === 1, 'The image reply was not stored.');
  assert(
    hotStored.replies[0].text === hotText,
    'The stored image reply text does not match.'
  );
  assert(
    typeof hotStored.replies[0].imageUrl === 'string' &&
      hotStored.replies[0].imageUrl.startsWith('data:image/png;base64,'),
    'The stored image reply is missing its image URL.'
  );
  assert(
    hotStored.replies[0].imageAlt === imageAlt,
    `The stored image reply alt was ${String(
      hotStored.replies[0].imageAlt
    )}.`
  );

  const afterReplies = await getJson('/api/preview/content-posts');
  assert(
    afterReplies.limit === 10 && afterReplies.used === 3,
    `Combined counter should be 3/10 after a caption and two replies, got ${String(
      afterReplies.used
    )}/${String(afterReplies.limit)}.`
  );

  const setLimit = await postJson('/api/preview/content-posts', { used: 10 });
  assert(setLimit.response.ok, 'Could not set the preview combined counter.');

  await coldCard.locator('button.mc-reply-toggle').click();
  const coldThread = coldCard.locator('.mc-replies');
  await waitFor('cold reply thread', () => coldThread.isVisible());
  await coldThread
    .locator('.mc-replies__input')
    .fill('This reply should be over the daily cap.');
  await coldThread.locator('.mc-replies__submit').click();
  const limitError = coldThread.locator('.mc-replies__error');
  await waitFor('combined limit error', () => limitError.isVisible());
  const limitErrorText = (await limitError.innerText()).trim();
  assert(
    limitErrorText === CONTENT_POST_LIMIT_MESSAGE,
    `The combined limit error was: ${limitErrorText}`
  );

  const coldStored = await getJson(
    `/api/replies?captionId=${encodeURIComponent(COLD_CAPTION_ID)}`
  );
  assert(
    coldStored.replies.length === 0,
    'A reply was stored even though the combined limit rejected it.'
  );

  assert(
    (await page.locator('.mc-toast--error').count()) === 0,
    'An unexpected error toast appeared during the reply flow.'
  );
  assert(
    pageErrors.length === 0,
    `Uncaught page errors: ${pageErrors.join(' | ')}`
  );
  assert(
    consoleErrors.length === 0,
    `Console errors: ${consoleErrors.join(' | ')}`
  );

  console.log('REPLY E2E PASS');
  console.log(
    JSON.stringify(
      {
        caption: {
          id: OWN_CAPTION_ID,
          combinedPostsAfterCaption: initialPosts.used,
        },
        textReply: { stored: ownStored.replies.length, imageUrl: false },
        imageReply: {
          stored: hotStored.replies.length,
          imageSrcPrefix: renderedSrc.slice(0, 30),
          imageAlt,
          previewRemovedAndReattached: true,
        },
        combinedPostsAfterReplies: afterReplies.used,
        combinedLimit: {
          limit: afterReplies.limit,
          forcedUsed: 10,
          rejectionMessage: limitErrorText,
          storedAfterRejection: coldStored.replies.length,
        },
        redditShareControlInReplies: false,
        consoleErrors: 0,
        pageErrors: 0,
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(
    `REPLY E2E FAIL: ${error instanceof Error ? error.message : String(error)}`
  );
  if (page !== null) {
    try {
      await page.screenshot({
        path: resolve(ROOT, 'screenshots', `reply-e2e-failure-${Date.now()}.png`),
        fullPage: true,
      });
    } catch {
      // Ignore screenshot failures.
    }
  }
  process.exitCode = 1;
} finally {
  if (browser !== null) {
    await browser.close().catch(() => undefined);
  }
  if (previewChild !== null) {
    previewChild.kill();
  }
  try {
    await fetch(`${BASE}/api/preview/reset`, { method: 'POST' });
  } catch {
    // The preview may already be gone.
  }
}
