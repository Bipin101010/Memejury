import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4173';
const SCREENSHOT_DIR = resolve(ROOT, 'demo');
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const PNG_DATA_URL = `data:image/png;base64,${PNG.toString('base64')}`;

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

async function badgeColorCount(page, hex) {
  return page.locator('canvas.mc-cert__canvas').evaluate((node, color) => {
    const canvas = node;
    const ctx = canvas.getContext('2d');
    if (ctx === null) {
      return -1;
    }
    const red = Number.parseInt(color.slice(1, 3), 16);
    const green = Number.parseInt(color.slice(3, 5), 16);
    const blue = Number.parseInt(color.slice(5, 7), 16);
    const box = { x: 188, y: 988, width: 150, height: 136 };
    const data = ctx.getImageData(box.x, box.y, box.width, box.height).data;
    let count = 0;
    for (let index = 0; index < data.length; index += 4) {
      if (
        data[index] === red &&
        data[index + 1] === green &&
        data[index + 2] === blue &&
        data[index + 3] === 255
      ) {
        count += 1;
      }
    }
    return count;
  }, hex);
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

const certificate = {
  sessionId: '2026-12-07:day',
  dateKey: '2026-12-07',
  caseId: 'case-certificate-e2e',
  caseTitle: 'The Great Desk Chair Debate',
  captionId: 'caption-certificate-e2e',
  caption:
    'When the WiFi drops and the whole group chat becomes a search party.',
  imageUrl: PNG_DATA_URL,
  imageAlt: 'A tiny test meme',
  rank: 1,
  title: 'Meme God',
  level: 9,
  levelTitle: 'Chief Justice of Chaos',
  aura: 120,
  wins: 9,
  losses: 2,
  netScore: 7,
  isChampion: true,
  resultAt: Date.now(),
};

const auraCertificate = {
  ...certificate,
  sessionId: '2026-12-06:day',
  dateKey: '2026-12-06',
  caseId: 'case-certificate-e2e-aura',
  caseTitle: 'The Aura Audit',
  captionId: 'caption-certificate-e2e-aura',
  caption: 'Turns out the aura was stored in the group chat all along.',
  imageUrl: undefined,
  rank: 2,
  title: 'Aura Overlord',
  level: 4,
  levelTitle: 'Associate Justice',
  aura: 60,
  wins: 7,
  losses: 4,
  netScore: 3,
  isChampion: false,
  resultAt: Date.now() - 86400000,
};

const consoleErrors = [];
const pageErrors = [];
const uploadRequests = [];
let browser = null;
let page = null;
let previewChild = null;

try {
  await mkdir(SCREENSHOT_DIR, { recursive: true });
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
  page.on('request', (request) => {
    if (
      request.method() !== 'POST' ||
      !request.url().endsWith('/api/exhibit/upload')
    ) {
      return;
    }
    const payload = request.postData();
    if (payload === null) {
      return;
    }
    try {
      uploadRequests.push(JSON.parse(payload));
    } catch {
      // Ignore malformed upload payloads captured from the page.
    }
  });

  await page.addLocatorHandler(
    page.getByRole('button', { name: 'Dismiss Hall of Fame reveal' }),
    async (button) => {
      await button.click();
    }
  );

  await page.route('**/api/certificates', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        certificates: [certificate, auraCertificate],
      }),
    });
  });

  await page.goto(`${BASE}/game.html?screen=court`, {
    waitUntil: 'domcontentloaded',
  });
  await waitFor('court header', () =>
    page.locator('.mc-header__name').isVisible()
  );
  await page.getByRole('button', { name: 'You', exact: true }).click();

  await waitFor('profile screen', () =>
    page.getByRole('heading', { name: 'My certificates' }).isVisible()
  );
  await waitFor('certificate row', () =>
    page.locator('.mc-cert-row').first().isVisible()
  );
  await page
    .locator('.mc-cert-row')
    .first()
    .getByRole('button', { name: 'View certificate' })
    .click();

  await waitFor('certificate dialog', () =>
    page.getByRole('heading', { name: 'Your MEMEJURY certificate' }).isVisible()
  );

  const certDialog = page.getByRole('dialog');
  assert(
    (await certDialog.getByText('Share to Reddit', { exact: true }).count()) === 0,
    'The certificate modal must not show a Share to Reddit control.'
  );
  assert(
    (await certDialog.getByText('Post certificate text to Reddit', { exact: true }).count()) ===
      0,
    'The certificate modal must not show a Reddit post control.'
  );
  assert(
    await certDialog.getByRole('button', { name: 'Share to other apps' }).isVisible(),
    'The certificate modal is missing the external share button.'
  );
  assert(
    await certDialog.getByRole('button', { name: 'Download PNG' }).isVisible(),
    'The certificate modal is missing the Download PNG button.'
  );

  const paper = certDialog.locator('.mc-cert__paper');
  assert(await paper.isVisible(), 'The certificate preview is missing.');
  assert(
    await page.locator('.mc-cert__meme-image').isVisible(),
    'The winning meme image did not render in the certificate.'
  );
  const previewText = (await paper.innerText()).toLowerCase();
  for (const expected of [
    'memejury',
    'every meme deserves a verdict',
    'rank #1',
    'official memejury champion',
    'winning meme',
    'competition period',
    'when the wifi drops',
  ]) {
    assert(
      previewText.includes(expected),
      `Certificate preview is missing: ${expected}`
    );
  }

  const earnedArea = certDialog.locator('.mc-cert__earned');
  assert(
    await earnedArea.isVisible(),
    'The certificate preview is missing the earned-title badge area.'
  );
  const earnedText = (await earnedArea.innerText()).toLowerCase();
  assert(
    earnedText.includes('earned title') && earnedText.includes('meme god'),
    `The Meme God earned-title badge area is missing its label or title: ${earnedText}`
  );
  const memeGodBadge = certDialog.locator(
    '.mc-cert__earned svg[aria-label="Meme God title seal"]'
  );
  assert(
    await memeGodBadge.isVisible(),
    'The Meme God title badge did not render in the certificate preview.'
  );
  const memeGodSealPath = await memeGodBadge.locator('path').first().getAttribute('d');
  assert(
    memeGodSealPath !== null && memeGodSealPath.length > 20,
    'The Meme God title badge is missing its seal path.'
  );

  const canvasSize = await certDialog.locator('canvas.mc-cert__canvas').evaluate((node) => {
    const canvas = node;
    return { width: canvas.width, height: canvas.height };
  });
  assert(
    canvasSize.width === 3508 && canvasSize.height === 2480,
    `Certificate canvas should be A4 landscape at 300 DPI, got ${canvasSize.width}x${canvasSize.height}.`
  );

  await certDialog.getByRole('button', { name: 'Download PNG' }).click();
  await waitFor('certificate upload request', () =>
    uploadRequests.some(
      (payload) =>
        typeof payload.dataUrl === 'string' &&
        payload.dataUrl.startsWith('data:image/png;base64,')
    )
  );
  const upload = uploadRequests
    .filter((payload) => typeof payload.dataUrl === 'string')
    .pop();
  assert(
    upload !== undefined && upload.dataUrl.length > 1000,
    'Certificate upload did not contain a rendered PNG data URL.'
  );
  const hostedLink = page.getByTestId('certificate-open-link');
  await waitFor('hosted certificate link', () => hostedLink.isVisible());
  const href = await hostedLink.getAttribute('href');
  assert(
    href !== null && href.startsWith('data:image/png;base64,'),
    `The hosted certificate link should point at the uploaded PNG, got ${String(
      href
    )}.`
  );
  assert(
    await certDialog.getByText(/Certificate image is ready/).isVisible(),
    'The certificate status did not confirm the hosted image.'
  );

  const memeGodPaperPixels = await badgeColorCount(page, '#3a2408');
  assert(
    memeGodPaperPixels > 200,
    `The exported canvas is missing the Meme God title badge look (paper pixels: ${memeGodPaperPixels}).`
  );

  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'certificate-e2e.png'),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await new Promise((resolveSleep) => setTimeout(resolveSleep, 400));
  const mobile = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert(
    mobile.scrollWidth <= mobile.innerWidth + 1,
    `Mobile certificate overflow: scrollWidth ${mobile.scrollWidth} > innerWidth ${mobile.innerWidth}`
  );
  assert(
    await certDialog.getByRole('button', { name: 'Download PNG' }).isVisible(),
    'Download PNG disappeared on mobile.'
  );
  assert(
    await certDialog.locator('.mc-cert__meme-image').isVisible(),
    'The winning meme image disappeared on mobile.'
  );
  const mobileText = (await paper.innerText()).toLowerCase();
  assert(
    mobileText.includes('every meme deserves a verdict') &&
      mobileText.includes('rank #1') &&
      mobileText.includes('when the wifi drops'),
    'Certificate branding or winning meme text disappeared on mobile.'
  );
  assert(
    await certDialog.locator('.mc-cert__earned .mc-title-badge').isVisible(),
    'The earned-title badge disappeared on mobile.'
  );

  await page.setViewportSize({ width: 1280, height: 900 });
  await new Promise((resolveSleep) => setTimeout(resolveSleep, 300));
  await certDialog.getByRole('button', { name: 'Close', exact: true }).click();
  await waitFor('certificate dialog closed', async () => {
    return (await certDialog.isVisible()) === false;
  });

  const auraRow = page.locator(
    '[data-certificate-session="2026-12-06:day"]'
  );
  await waitFor('aura certificate row', () => auraRow.isVisible());
  await auraRow.getByRole('button', { name: 'View certificate' }).click();
  await waitFor('aura certificate dialog', () =>
    page.getByRole('heading', { name: 'Your MEMEJURY certificate' }).isVisible()
  );

  const auraEarnedText = (
    await certDialog.locator('.mc-cert__earned').innerText()
  ).toLowerCase();
  assert(
    auraEarnedText.includes('earned title') &&
      auraEarnedText.includes('aura overlord'),
    `The Aura Overlord earned-title badge area is missing its label or title: ${auraEarnedText}`
  );
  const auraBadge = certDialog.locator(
    '.mc-cert__earned svg[aria-label="Aura Overlord title seal"]'
  );
  assert(
    await auraBadge.isVisible(),
    'The Aura Overlord title badge did not render in the certificate preview.'
  );
  const auraSealPath = await auraBadge.locator('path').first().getAttribute('d');
  assert(
    auraSealPath !== null && auraSealPath !== memeGodSealPath,
    'The Aura Overlord badge should use a different seal shape than Meme God.'
  );

  const uploadsBeforeAura = uploadRequests.length;
  await certDialog.getByRole('button', { name: 'Download PNG' }).click();
  await waitFor('aura certificate upload request', () =>
    uploadRequests.length > uploadsBeforeAura
  );
  const auraPaperPixels = await badgeColorCount(page, '#241348');
  const memeGodPaperAfterAura = await badgeColorCount(page, '#3a2408');
  assert(
    auraPaperPixels > 200,
    `The exported canvas is missing the Aura Overlord title badge look (paper pixels: ${auraPaperPixels}).`
  );
  assert(
    memeGodPaperAfterAura === 0,
    'The exported canvas still shows the Meme God badge colors after switching certificates.'
  );

  assert(
    pageErrors.length === 0,
    `Uncaught page errors: ${pageErrors.join(' | ')}`
  );
  assert(
    consoleErrors.length === 0,
    `Console errors: ${consoleErrors.join(' | ')}`
  );

  console.log('CERTIFICATE E2E PASS');
  console.log(
    'Modal: no Share to Reddit, external share and Download PNG present.'
  );
  console.log(
    'Certificate: winning image, caption, rank #1, W/L, competition period, and OFFICIAL MEMEJURY CHAMPION render.'
  );
  console.log(
    'Download: rendered a PNG data URL, posted it to /api/exhibit/upload, and exposed the hosted-image link.'
  );
  console.log(
    `Canvas: ${canvasSize.width}x${canvasSize.height}. Mobile: scrollWidth ${mobile.scrollWidth} at innerWidth ${mobile.innerWidth}.`
  );
  console.log(
    `Title badges: Meme God preview seal + ${memeGodPaperPixels} canvas paper px; Aura Overlord preview seal + ${auraPaperPixels} canvas paper px; seal shapes differ.`
  );
  console.log('Console errors: none.');
  console.log('Page errors: none.');
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`CERTIFICATE E2E FAIL: ${message}`);
  if (page !== null) {
    await page
      .screenshot({
        path: resolve(
          SCREENSHOT_DIR,
          `certificate-failure-${Date.now()}.png`
        ),
        fullPage: true,
      })
      .catch(() => undefined);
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