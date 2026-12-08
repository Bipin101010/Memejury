import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4173';
const SCREENSHOT_DIR = resolve(ROOT, 'screenshots');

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
    await sleep(80);
  }
  throw new Error(
    `Timed out waiting for ${description}${
      lastError instanceof Error ? `: ${lastError.message}` : ''
    }`
  );
}

async function boxOf(locator) {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom,
    };
  });
}

async function gotoCourt(page) {
  await page.goto(`${BASE}/game.html?screen=court`, {
    waitUntil: 'domcontentloaded',
  });
  await waitFor('court header', () => page.locator('.mc-header__name').isVisible());
  await waitFor('composer bar', () =>
    page.getByTestId('composer-bar').isVisible()
  );
  await waitFor('home banners', () =>
    page.getByTestId('home-banners').isVisible()
  );
  await waitFor('gallery card', () =>
    page.locator('.mc-gallery__list .mc-vote-card').first().isVisible()
  );
  const hall = page.locator('.mc-hall');
  const hallOpen = await hall
    .waitFor({ state: 'visible', timeout: 1200 })
    .then(() => true)
    .catch(() => false);
  if (hallOpen) {
    await page
      .getByRole('button', { name: 'Dismiss Hall of Fame reveal' })
      .click();
    await waitFor('Hall of Fame dismissed', async () => (await hall.count()) === 0);
  }
}

async function openComposer(page) {
  await page.getByTestId('composer-bar').click();
  await waitFor('composer modal', () =>
    page.getByTestId('composer-modal').isVisible()
  );
  await waitFor('composer textarea', () =>
    page.locator('textarea').first().isVisible()
  );
}

async function closedComposer(page, description) {
  await waitFor(description, async () =>
    (await page.getByTestId('composer-modal').count()) === 0
  );
}

const consoleErrors = [];
const pageErrors = [];
let browser = null;
let page = null;
let previewChild = null;

try {
  await mkdir(SCREENSHOT_DIR, { recursive: true });
  previewChild = await ensurePreview();
  browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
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

  await gotoCourt(page);

  const banners = page.locator('.mc-home-banner');
  assert((await banners.count()) === 2, 'Expected exactly two compact banners.');
  assert(
    await page.locator('.mc-home-banner--brand').getByText('Every meme deserves a verdict.', { exact: true }).isVisible(),
    'Brand banner headline is missing.'
  );
  assert(
    await page.getByText('any topic', { exact: true }).isVisible(),
    'The any-topic highlight is missing.'
  );

  const mobileBannerBoxes = await banners.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    })
  );
  assert(
    Math.abs(mobileBannerBoxes[0].x - mobileBannerBoxes[1].x) < 2,
    'Mobile banners are not stacked on the same axis.'
  );
  assert(
    mobileBannerBoxes[1].y > mobileBannerBoxes[0].y + 10,
    'Mobile banners are not vertically stacked.'
  );

  const mobileTopClock = page.getByTestId('top-clock');
  assert(await mobileTopClock.isVisible(), 'Mobile top timer strip is missing.');
  assert(
    !(await page.locator('.mc-side-stack .mc-clock').isVisible().catch(() => false)),
    'Desktop sidebar clock is visible on mobile.'
  );

  assert(
    !(await page.locator('.mc-tabs').isVisible().catch(() => false)),
    'Inline header tabs should be hidden on mobile.'
  );

  const bottomNav = page.getByTestId('bottom-nav');
  assert(await bottomNav.isVisible(), 'Mobile bottom navigation is missing.');
  const navButtons = bottomNav.locator('button');
  assert((await navButtons.count()) === 4, 'Bottom navigation needs four tabs.');
  for (let index = 0; index < 4; index += 1) {
    const box = await boxOf(navButtons.nth(index));
    assert(
      box.x >= -1 && box.right <= 391 && box.height >= 44,
      `Bottom navigation tab ${index + 1} is clipped or too short.`
    );
  }

  const gallery = page.locator('.mc-gallery');
  const firstCard = page.locator('.mc-gallery__list .mc-vote-card').first();
  const galleryBox = await boxOf(gallery);
  const firstCardBox = await boxOf(firstCard);
  assert(
    galleryBox.y < 844,
    `Gallery does not start above the fold at 390x844 (top ${galleryBox.y}).`
  );
  assert(
    firstCardBox.y < 844,
    `First gallery card is below the fold at 390x844 (top ${firstCardBox.y}).`
  );
  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'compact-home-390-above-fold.png'),
  });

  await openComposer(page);
  assert(
    await page.getByRole('heading', { name: 'Post the meme' }).isVisible(),
    'Modal does not contain the full caption editor.'
  );
  assert(
    await page.getByLabel('Image (optional)').isVisible(),
    'Modal editor is missing the image URL field.'
  );
  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'compact-composer-modal-390.png'),
  });
  await page.getByRole('button', { name: 'Close composer' }).click();
  await closedComposer(page, 'composer close button');

  await openComposer(page);
  await page.locator('.mc-modal__backdrop').click({ position: { x: 4, y: 4 } });
  await closedComposer(page, 'composer backdrop dismissal');

  await openComposer(page);
  await page.keyboard.press('Escape');
  await closedComposer(page, 'composer Escape dismissal');

  await openComposer(page);
  const composerText = `Compact E2E ${Date.now()} - the fold is the evidence.`;
  await page.locator('textarea').first().fill(composerText);
  const submit = page.getByRole('button', { name: 'Post the meme' });
  await waitFor('enabled composer submit', () => submit.isEnabled());
  await submit.click();
  await closedComposer(page, 'composer closes after submit');
  await waitFor('on-record composer status', () =>
    page.locator('[data-testid="composer-bar"].mc-composer--record').isVisible()
  );

  await bottomNav.getByRole('button', { name: 'Live Top 10' }).click();
  await waitFor('Live Top 10 view', () => page.locator('.mc-top10').isVisible());
  assert(
    await bottomNav
      .getByRole('button', { name: 'Live Top 10' })
      .getAttribute('aria-current') === 'page',
    'Live Top 10 tab is not marked active.'
  );
  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'compact-top10-390.png'),
  });

  await bottomNav.getByRole('button', { name: 'Your Votes' }).click();
  await waitFor('Your Votes view', () =>
    page.locator('.mc-your-votes').isVisible()
  );
  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'compact-votes-390.png'),
  });

  await bottomNav.getByRole('button', { name: 'Previous' }).click();
  await waitFor('Previous view', () =>
    page.locator('.mc-last-verdict').isVisible()
  );
  assert(
    await page.locator('.mc-clock').first().isVisible(),
    'Previous view is missing the CourtClock.'
  );
  assert(
    !(await page.getByTestId('top-clock').isVisible().catch(() => false)),
    'Previous view duplicates the top timer strip.'
  );
  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'compact-previous-390.png'),
  });

  await bottomNav.getByRole('button', { name: 'Feed / Home' }).click();
  await waitFor('Feed view restored', () =>
    page.getByTestId('home-banners').isVisible()
  );

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => { const app = document.querySelector('.mc-app'); if (app instanceof HTMLElement) { app.scrollTop = 0; } });
  await sleep(350);
  const desktopBannerBoxes = await banners.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    })
  );
  assert(
    desktopBannerBoxes[1].x > desktopBannerBoxes[0].x + 10,
    'Desktop banners are not side by side.'
  );
  assert(
    Math.abs(desktopBannerBoxes[0].y - desktopBannerBoxes[1].y) < 3,
    'Desktop banners do not share a row.'
  );
  assert(
    !(await page.getByTestId('top-clock').isVisible().catch(() => false)),
    'Top timer strip should be hidden on desktop.'
  );
  assert(
    await page.locator('.mc-side-stack .mc-clock').isVisible(),
    'Desktop sidebar clock is missing.'
  );
  assert(
    !(await page.getByTestId('bottom-nav').isVisible().catch(() => false)),
    'Bottom navigation should be hidden on desktop.'
  );
  assert(
    await page.locator('.mc-tabs').isVisible(),
    'Desktop header tabs should remain visible.'
  );
  const desktopFirstCard = await boxOf(
    page.locator('.mc-gallery__list .mc-vote-card').first()
  );
  assert(
    desktopFirstCard.y < 900,
    `First gallery card is below the fold at 1440x900 (top ${desktopFirstCard.y}).`
  );
  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'compact-home-1440-above-fold.png'),
  });

  const widths = [320, 375, 430, 768, 900, 999, 1000, 1440];
  const widthChecks = [];
  for (const width of widths) {
    const height = width <= 430 ? 844 : 900;
    await page.setViewportSize({ width, height });
    await page.evaluate(() => { const app = document.querySelector('.mc-app'); if (app instanceof HTMLElement) { app.scrollTop = 0; } });
    await sleep(250);
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    }));
    assert(
      metrics.scrollWidth <= metrics.innerWidth + 1,
      `${width}px overflow: scrollWidth ${metrics.scrollWidth} > ${metrics.innerWidth}`
    );

    const composerBox = await boxOf(page.getByTestId('composer-bar'));
    assert(composerBox.x >= -1, `${width}px composer is clipped on the left.`);
    assert(
      composerBox.right <= width + 1,
      `${width}px composer is clipped on the right.`
    );
    assert(
      composerBox.y < height,
      `${width}px composer is below the fold.`
    );

    const galleryTop = (await boxOf(page.locator('.mc-gallery'))).y;
    assert(
      galleryTop < height,
      `${width}px feed is not visible above the fold (top ${galleryTop}).`
    );

    const navVisible = await page
      .getByTestId('bottom-nav')
      .isVisible()
      .catch(() => false);
    assert(
      navVisible === (width <= 999),
      `${width}px bottom navigation visibility ${String(navVisible)} is wrong.`
    );

    const topClockVisible = await page
      .getByTestId('top-clock')
      .isVisible()
      .catch(() => false);
    assert(
      topClockVisible === (width <= 999),
      `${width}px top timer visibility ${String(topClockVisible)} is wrong.`
    );

    const sideClockVisible = await page
      .locator('.mc-side-stack .mc-clock')
      .isVisible()
      .catch(() => false);
    assert(
      sideClockVisible === (width >= 1000),
      `${width}px sidebar clock visibility ${String(sideClockVisible)} is wrong.`
    );

    const sideStackVisible = await page
      .locator('.mc-side-stack')
      .first()
      .isVisible()
      .catch(() => false);
    assert(
      sideStackVisible === (width >= 1000),
      `${width}px side stack visibility ${String(sideStackVisible)} is wrong.`
    );

    const tabsVisible = await page
      .locator('.mc-tabs')
      .isVisible()
      .catch(() => false);
    assert(
      tabsVisible === (width >= 1000),
      `${width}px header tab visibility ${String(tabsVisible)} is wrong.`
    );

    const appBottomPadding = await page
      .locator('.mc-app')
      .evaluate((element) => parseFloat(getComputedStyle(element).paddingBottom));
    if (width <= 999) {
      assert(
        appBottomPadding >= 67 && appBottomPadding <= 69,
        `${width}px app bottom padding ${appBottomPadding} does not clear the 68px nav.`
      );
      const navBox = await boxOf(page.getByTestId('bottom-nav'));
      assert(
        Math.abs(navBox.bottom - height) <= 1,
        `${width}px bottom nav does not sit on the viewport bottom (${navBox.bottom}).`
      );
      assert(
        navBox.height >= 44,
        `${width}px bottom nav is too short (${navBox.height}px).`
      );
      await page.evaluate(() => { const app = document.querySelector('.mc-app'); if (app instanceof HTMLElement) { app.scrollTop = app.scrollHeight; } });
      await sleep(150);
      const footerBox = await boxOf(page.locator('.mc-footer'));
      assert(
        footerBox.bottom <= navBox.y + 1,
        `${width}px footer is covered by the bottom nav (${footerBox.bottom} > ${navBox.y}).`
      );
      await page.evaluate(() => { const app = document.querySelector('.mc-app'); if (app instanceof HTMLElement) { app.scrollTop = 0; } });
      await sleep(80);
    } else {
      assert(
        appBottomPadding === 0,
        `${width}px app should not reserve bottom nav space (${appBottomPadding}px).`
      );
    }

    await page.screenshot({
      path: resolve(SCREENSHOT_DIR, `compact-width-${width}.png`),
    });
    widthChecks.push({ width, ...metrics });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/case', async (route) => {
    const response = await route.fetch();
    const payload = await response.json();
    const previous = payload.previous;
    assert(previous !== null && previous !== undefined, 'Previous case missing.');
    const champion = {
      id: 'glass-preview-champion',
      text: 'Clear glass, clean evidence, guilty of being funny.',
      isClerk: false,
      authorName: 'Preview Plaintiff',
      votes: 9,
      rank: 1,
    };
    previous.verdict = {
      caseId: previous.case.id,
      dateKey: previous.dateKey,
      sessionId: `${previous.dateKey}-night`,
      status: 'computed',
      champion,
      top: [
        champion,
        {
          id: 'glass-preview-runner-up',
          text: 'Second place, still behind glass.',
          isClerk: false,
          authorName: 'Preview Defendant',
          votes: 5,
          rank: 2,
        },
      ],
      totalVotes: 14,
      submissionCount: 2,
      judgeQuip: 'Transparent evidence, opaque humor.',
      computedAt: Date.now(),
      championIsClerk: false,
    };
    await route.fulfill({ response, json: payload });
  });

  await gotoCourt(page);
  const nav = page.getByTestId('bottom-nav');
  await nav.getByRole('button', { name: 'Previous' }).click();
  await waitFor('glass verdict trigger', () =>
    page.getByRole('button', { name: 'View verdict' }).isVisible()
  );
  await page.getByRole('button', { name: 'View verdict' }).click();
  await waitFor('glass verdict modal', () =>
    page.locator('.mc-verdict').isVisible()
  );
  await sleep(500);

  const glass = await page.evaluate(() => {
    const backdrop = document.querySelector('.mc-verdict-backdrop');
    const panel = document.querySelector('.mc-verdict');
    const inner = document.querySelector('.mc-verdict__panel');
    if (!backdrop || !panel || !inner) {
      throw new Error('Glass verdict elements are missing.');
    }
    const backdropStyle = getComputedStyle(backdrop);
    const panelStyle = getComputedStyle(panel);
    const innerStyle = getComputedStyle(inner);
    const beforeStyle = getComputedStyle(panel, '::before');
    const rect = panel.getBoundingClientRect();
    return {
      backdropColor: backdropStyle.backgroundColor,
      backdropFilter: backdropStyle.backdropFilter,
      webkitBackdropFilter: backdropStyle.webkitBackdropFilter,
      width: rect.width,
      height: rect.height,
      viewportHeight: window.innerHeight,
      maxHeight: panelStyle.maxHeight,
      borderWidth: panelStyle.borderTopWidth,
      borderColor: panelStyle.borderTopColor,
      innerBackground: innerStyle.backgroundColor,
      panelOverflowY: innerStyle.overflowY,
      beforeContent: beforeStyle.content,
      beforeTop: beforeStyle.top,
      beforeLeft: beforeStyle.left,
      beforeRight: beforeStyle.right,
      beforeBottom: beforeStyle.bottom,
      beforeBackground: beforeStyle.backgroundColor,
    };
  });

  assert(
    glass.backdropColor === 'rgba(24, 18, 12, 0.45)',
    `Unexpected glass backdrop color: ${glass.backdropColor}`
  );
  assert(
    glass.backdropFilter.includes('blur(6px)'),
    `Unexpected backdrop filter: ${glass.backdropFilter}`
  );
  assert(
    glass.width <= 380.5 && glass.width >= 340,
    `Mobile glass panel width is not compact: ${glass.width}`
  );
  assert(
    glass.height <= glass.viewportHeight * 0.86 + 1,
    `Glass panel exceeds 86dvh: ${glass.height} of ${glass.viewportHeight}`
  );
  assert(
    glass.borderWidth === '1px' &&
      glass.borderColor === 'rgba(217, 164, 65, 0.4)',
    `Glass border is wrong: ${glass.borderWidth} ${glass.borderColor}`
  );
  assert(
    glass.innerBackground === 'rgb(21, 11, 7)',
    `Glass inner is not opaque: ${glass.innerBackground}`
  );
  assert(glass.panelOverflowY === 'auto', 'Glass panel is not scrollable.');
  assert(
    glass.beforeContent !== 'none' &&
      glass.beforeTop === '-8px' &&
      glass.beforeLeft === '-8px' &&
      glass.beforeBottom === '-8px' &&
      glass.beforeRight === '-8px',
    'Outer translucent rim is missing or not inset -8px.'
  );

  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'compact-glass-verdict-390.png'),
  });
  await page.getByRole('button', { name: 'Close verdict ceremony' }).click();
  await waitFor('glass modal close button', async () =>
    (await page.locator('.mc-verdict').count()) === 0
  );

  await page.getByRole('button', { name: 'View verdict' }).click();
  await waitFor('glass modal reopen', () => page.locator('.mc-verdict').isVisible());
  await page.locator('.mc-verdict-backdrop').click({ position: { x: 5, y: 5 } });
  await waitFor('glass backdrop dismissal', async () =>
    (await page.locator('.mc-verdict').count()) === 0
  );

  await page.getByRole('button', { name: 'View verdict' }).click();
  await waitFor('glass modal second reopen', () =>
    page.locator('.mc-verdict').isVisible()
  );
  await page.keyboard.press('Escape');
  await waitFor('glass Escape dismissal', async () =>
    (await page.locator('.mc-verdict').count()) === 0
  );

  await page.getByRole('button', { name: 'View verdict' }).click();
  await waitFor('glass modal third reopen', () =>
    page.locator('.mc-verdict').isVisible()
  );
  const skip = page.getByRole('button', { name: 'Skip to verdict' });
  if (await skip.isVisible().catch(() => false)) {
    await skip.click();
    await waitFor('verdict reveal after skip', () =>
      page.locator('.mc-verdict__reveal').isVisible()
    );
  }
  await page.getByRole('button', { name: 'Close verdict ceremony' }).click();
  await waitFor('glass modal final close', async () =>
    (await page.locator('.mc-verdict').count()) === 0
  );

  await page.setViewportSize({ width: 1440, height: 900 });
  await sleep(250);
  await page.getByRole('button', { name: 'View verdict' }).click();
  await waitFor('desktop glass modal', () => page.locator('.mc-verdict').isVisible());
  await sleep(400);
  const desktopGlass = await page.evaluate(() => {
    const panel = document.querySelector('.mc-verdict');
    const backdrop = document.querySelector('.mc-verdict-backdrop');
    if (!panel || !backdrop) {
      throw new Error('Desktop glass verdict elements are missing.');
    }
    return {
      width: panel.getBoundingClientRect().width,
      backdropColor: getComputedStyle(backdrop).backgroundColor,
    };
  });
  assert(
    Math.abs(desktopGlass.width - 380) <= 1,
    `Desktop glass panel is not 380px wide: ${desktopGlass.width}`
  );
  assert(
    desktopGlass.backdropColor === 'rgba(24, 18, 12, 0.45)',
    `Desktop glass backdrop color is wrong: ${desktopGlass.backdropColor}`
  );
  await page.screenshot({
    path: resolve(SCREENSHOT_DIR, 'compact-glass-verdict-1440.png'),
  });
  await page.getByRole('button', { name: 'Close verdict ceremony' }).click();
  await waitFor('desktop glass modal close', async () =>
    (await page.locator('.mc-verdict').count()) === 0
  );

  assert(
    pageErrors.length === 0,
    `Uncaught page errors: ${pageErrors.join(' | ')}`
  );
  assert(
    consoleErrors.length === 0,
    `Console errors: ${consoleErrors.join(' | ')}`
  );

  console.log('COMPACT UI E2E PASS');
  console.log(
    JSON.stringify(
      {
        mobileBanners: mobileBannerBoxes,
        desktopBanners: desktopBannerBoxes,
        firstCardWithin390x844: Math.round(firstCardBox.y),
        firstCardWithin1440x900: Math.round(desktopFirstCard.y),
        widthChecks,
        glass,
        desktopGlass,
        screenshots: [
          'compact-home-390-above-fold.png',
          'compact-composer-modal-390.png',
          'compact-top10-390.png',
          'compact-votes-390.png',
          'compact-previous-390.png',
          'compact-home-1440-above-fold.png',
          ...widths.map((width) => `compact-width-${width}.png`),
          'compact-glass-verdict-390.png',
          'compact-glass-verdict-1440.png',
        ],
        consoleErrors: 0,
        pageErrors: 0,
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(
    `COMPACT UI E2E FAIL: ${
      error instanceof Error ? error.message : String(error)
    }`
  );
  if (page !== null) {
    try {
      await page.screenshot({
        path: resolve(SCREENSHOT_DIR, `compact-failure-${Date.now()}.png`),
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