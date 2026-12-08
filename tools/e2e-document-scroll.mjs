import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4173';
const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

const consoleErrors = [];
const pageErrors = [];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function attachErrors(page, label) {
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(`${label}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => {
    pageErrors.push(`${label}: ${error.message}`);
  });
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
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await health()) {
      return child;
    }
    await sleep(300);
  }
  child.kill();
  throw new Error('Local preview did not become healthy on port 4173.');
}

async function readHallStorageKey() {
  const response = await fetch(`${BASE}/api/case`, {
    signal: AbortSignal.timeout(4000),
  });
  assert(response.ok, `Preview /api/case returned ${response.status}.`);
  const caseView = await response.json();
  const verdict = caseView.previous?.verdict;
  const sessionId =
    verdict?.sessionId ?? caseView.sessionId ?? verdict?.dateKey;
  assert(
    typeof sessionId === 'string' && sessionId.length > 0,
    'Cannot derive the Hall of Fame session key from /api/case.'
  );
  return `memecourt:hall-of-fame:v1:${sessionId}`;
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

async function openScreen(browser, viewport, screen, label, options = {}) {
  const context = await browser.newContext({
    viewport,
    hasTouch: viewport.width === MOBILE.width,
  });
  if (options.hallKey !== undefined) {
    await context.addInitScript((key) => {
      try {
        window.sessionStorage.setItem(key, '1');
      } catch {
        // Session storage can be unavailable; nothing else depends on it.
      }
    }, options.hallKey);
  }
  const page = await context.newPage();
  attachErrors(page, label);
  await page.goto(`${BASE}/game.html?screen=${screen}`, {
    waitUntil: 'domcontentloaded',
  });
  await waitFor(`${label}: header`, () =>
    page.locator('.mc-header__name').isVisible()
  );
  return { context, page };
}

async function waitForHall(page, label) {
  const hall = page.locator('.mc-hall');
  await hall
    .waitFor({ state: 'visible', timeout: 8000 })
    .catch(() => undefined);
  assert(
    (await hall.count()) > 0,
    `${label}: Hall of Fame did not auto-open for the scroll check.`
  );
  await sleep(150);
  return hall;
}

async function closeHall(page, hall, label) {
  await page
    .getByRole('button', { name: 'Dismiss Hall of Fame reveal' })
    .click();
  await waitFor(
    `${label}: Hall of Fame to close`,
    async () => (await hall.count()) === 0
  );
  await sleep(200);
}

async function metrics(page) {
  return page.evaluate(() => {
    const app = document.querySelector('.mc-app');
    const footer = document.querySelector('.mc-footer');
    const nav = document.querySelector('[data-testid="bottom-nav"]');
    if (!(app instanceof HTMLElement) || !footer || !nav) {
      throw new Error('Scroll targets are missing.');
    }
    const style = getComputedStyle(app);
    const footerRect = footer.getBoundingClientRect();
    const navRect = nav.getBoundingClientRect();
    const scrolling = document.scrollingElement;
    return {
      scrollY: window.scrollY,
      maxScroll:
        (scrolling?.scrollHeight ?? 0) - (scrolling?.clientHeight ?? 0),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      appScrollTop: app.scrollTop,
      appOverflowY: style.overflowY,
      appOverflowX: style.overflowX,
      appHeight: style.height,
      appMinHeight: style.minHeight,
      appScrollHeight: app.scrollHeight,
      appClientHeight: app.clientHeight,
      bodyInlineOverflow: document.body.style.overflow,
      footerTop: footerRect.top,
      footerBottom: footerRect.bottom,
      navTop: navRect.top,
      navBottom: navRect.bottom,
      navDisplay: getComputedStyle(nav).display,
    };
  });
}

async function windowScrollTo(page, top) {
  await page.evaluate((value) => {
    window.scrollTo(0, value);
  }, top);
  await sleep(200);
  return page.evaluate(() => window.scrollY);
}

async function wheelScroll(page, delta, point) {
  const at = point ?? { x: MOBILE.width / 2, y: MOBILE.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, delta);
  await sleep(450);
  return page.evaluate(() => window.scrollY);
}

async function touchScroll(page, startY, endY) {
  const client = await page.context().newCDPSession(page);
  const x = MOBILE.width / 2;
  try {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y: startY }],
    });
    const steps = 12;
    for (let step = 1; step <= steps; step += 1) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x, y: startY + ((endY - startY) * step) / steps },
        ],
      });
      await sleep(20);
    }
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  } finally {
    await client.detach().catch(() => undefined);
  }
  await sleep(650);
  return page.evaluate(() => window.scrollY);
}

async function assertDocumentScroller(page, label, options = {}) {
  const value = await metrics(page);
  assert(
    value.appOverflowY !== 'auto' && value.appOverflowY !== 'scroll',
    `${label}: .mc-app is still an inner scroller (overflow-y ${value.appOverflowY}).`
  );
  assert(
    value.appScrollTop === 0,
    `${label}: .mc-app has its own scroll offset (${value.appScrollTop}).`
  );
  if (options.requireScrollable !== false) {
    assert(
      value.maxScroll > 0,
      `${label}: document is not scrollable (${value.maxScroll}).`
    );
  }
  assert(
    value.scrollWidth <= value.innerWidth + 1,
    `${label}: horizontal overflow (${value.scrollWidth} > ${value.innerWidth}).`
  );
  return value;
}

async function checkMobileFeed(browser) {
  const label = 'mobile 390x844 feed';
  const { context, page } = await openScreen(browser, MOBILE, 'gallery', label);

  const hall = await waitForHall(page, label);
  const locked = await page.evaluate(() => ({
    bodyInlineOverflow: document.body.style.overflow,
    scrollY: window.scrollY,
  }));
  assert(
    locked.bodyInlineOverflow === 'hidden',
    `${label}: Hall of Fame did not lock document scrolling (body overflow "${locked.bodyInlineOverflow}").`
  );
  await closeHall(page, hall, label);

  const initial = await assertDocumentScroller(page, `${label} after Hall close`);
  assert(
    initial.bodyInlineOverflow !== 'hidden',
    `${label}: body overflow stayed locked after Hall of Fame closed.`
  );
  assert(initial.scrollY === 0, `${label}: feed did not start at the top.`);

  const afterWheel = await wheelScroll(page, 1000);
  assert(afterWheel > 0, `${label}: wheel did not change window.scrollY.`);
  const afterWheelMetrics = await metrics(page);
  assert(
    afterWheelMetrics.appScrollTop === 0,
    `${label}: wheel moved the .mc-app inner offset (${afterWheelMetrics.appScrollTop}).`
  );

  await windowScrollTo(page, 0);
  const afterTouch = await touchScroll(page, 690, 220);
  assert(afterTouch > 0, `${label}: touch drag did not change window.scrollY.`);
  const afterTouchMetrics = await metrics(page);
  assert(
    afterTouchMetrics.appScrollTop === 0,
    `${label}: touch moved the .mc-app inner offset (${afterTouchMetrics.appScrollTop}).`
  );

  await page.evaluate(() => {
    window.scrollTo(0, document.scrollingElement.scrollHeight);
  });
  await sleep(450);
  const bottom = await metrics(page);
  assert(bottom.scrollY > 0, `${label}: document did not reach the bottom.`);
  assert(
    Math.abs(bottom.scrollY - bottom.maxScroll) <= 2,
    `${label}: document did not reach max scroll (${bottom.scrollY} vs ${bottom.maxScroll}).`
  );
  assert(
    bottom.footerTop < bottom.innerHeight,
    `${label}: footer did not become reachable (top ${bottom.footerTop}).`
  );
  assert(
    bottom.footerBottom <= bottom.navTop + 1,
    `${label}: footer is covered by the bottom nav (${bottom.footerBottom} > ${bottom.navTop}).`
  );
  assert(
    Math.abs(bottom.navBottom - bottom.innerHeight) <= 1,
    `${label}: bottom nav is not pinned to the viewport bottom (${bottom.navBottom} vs ${bottom.innerHeight}).`
  );
  assert(
    bottom.scrollWidth <= bottom.innerWidth + 1,
    `${label}: horizontal overflow at the bottom (${bottom.scrollWidth} > ${bottom.innerWidth}).`
  );

  await context.close();
  return { initial, afterWheel, afterTouch, bottom };
}

async function checkEnterCourtThenFeed(browser) {
  const label = 'mobile 390x844 Enter Court then feed';
  const { context, page } = await openScreen(browser, MOBILE, 'gallery', label);
  const hall = await waitForHall(page, label);
  await page.getByRole('button', { name: 'Enter Court' }).click();
  await waitFor(`${label}: Hall closed`, async () => (await hall.count()) === 0);
  await waitFor(`${label}: court header`, () =>
    page.locator('.mc-header__name').isVisible()
  );
  await sleep(250);

  await page
    .getByTestId('bottom-nav')
    .getByRole('button', { name: 'Feed / Home' })
    .click();
  await waitFor(`${label}: feed restored`, () =>
    page.getByTestId('home-banners').isVisible()
  );
  await windowScrollTo(page, 0);

  const afterEnterWheel = await wheelScroll(page, 1000);
  assert(
    afterEnterWheel > 0,
    `${label}: feed did not scroll after Enter Court (window.scrollY ${afterEnterWheel}).`
  );
  const afterEnterMetrics = await metrics(page);
  assert(
    afterEnterMetrics.appScrollTop === 0,
    `${label}: .mc-app became an inner scroller after Enter Court.`
  );
  assert(
    afterEnterMetrics.bodyInlineOverflow !== 'hidden',
    `${label}: body overflow stayed locked after Enter Court.`
  );

  await page.evaluate(() => {
    window.scrollTo(0, document.scrollingElement.scrollHeight);
  });
  await sleep(450);
  const bottom = await metrics(page);
  assert(
    Math.abs(bottom.scrollY - bottom.maxScroll) <= 2,
    `${label}: feed did not reach max scroll after Enter Court.`
  );
  assert(
    bottom.footerBottom <= bottom.navTop + 1,
    `${label}: footer is covered by the bottom nav after Enter Court.`
  );
  assert(
    bottom.scrollWidth <= bottom.innerWidth + 1,
    `${label}: horizontal overflow after Enter Court.`
  );

  await context.close();
  return { afterEnterWheel, bottom };
}

async function checkDesktop(browser, hallKey) {
  const label = 'desktop 1440x900';
  const { context, page } = await openScreen(browser, DESKTOP, 'court', label, {
    hallKey,
  });

  const court = await assertDocumentScroller(page, `${label} court`, {
    requireScrollable: false,
  });
  const layout = await page.evaluate(() => {
    const header = document.querySelector('.mc-header');
    const heroGrid = document.querySelector('.mc-hero-grid');
    const sideStack = document.querySelector('.mc-side-stack');
    const nav = document.querySelector('[data-testid="bottom-nav"]');
    if (!header || !heroGrid || !sideStack || !nav) {
      throw new Error('Desktop layout targets are missing.');
    }
    return {
      headerPosition: getComputedStyle(header).position,
      gridColumns: getComputedStyle(heroGrid).gridTemplateColumns,
      sideDisplay: getComputedStyle(sideStack).display,
      navDisplay: getComputedStyle(nav).display,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  assert(
    layout.headerPosition === 'sticky',
    `${label}: header is not sticky (${layout.headerPosition}).`
  );
  assert(
    layout.sideDisplay !== 'none',
    `${label}: the desktop side stack disappeared.`
  );
  assert(
    layout.navDisplay === 'none',
    `${label}: the mobile bottom nav is visible on desktop.`
  );
  assert(
    layout.gridColumns.trim().split(/\s+/).length >= 2,
    `${label}: the two-column hero layout collapsed (${layout.gridColumns}).`
  );
  assert(
    layout.scrollWidth <= layout.innerWidth + 1,
    `${label}: horizontal overflow (${layout.scrollWidth} > ${layout.innerWidth}).`
  );
  assert(
    Math.abs(court.innerHeight - DESKTOP.height) <= 1,
    `${label}: viewport height is ${court.innerHeight}, expected ${DESKTOP.height}.`
  );

  let scrollMetrics = court;
  let afterWheel = 0;
  if (court.maxScroll > 0) {
    afterWheel = await wheelScroll(
      page,
      900,
      { x: DESKTOP.width / 2, y: DESKTOP.height / 2 }
    );
  } else {
    await page.goto(`${BASE}/game.html?screen=gallery`, {
      waitUntil: 'domcontentloaded',
    });
    await waitFor(`${label}: gallery header`, () =>
      page.locator('.mc-header__name').isVisible()
    );
    await waitFor(`${label}: gallery`, () =>
      page.locator('.mc-gallery').isVisible()
    );
    scrollMetrics = await assertDocumentScroller(page, `${label} gallery`);
    afterWheel = await wheelScroll(
      page,
      900,
      { x: DESKTOP.width / 2, y: DESKTOP.height / 2 }
    );
  }
  assert(
    afterWheel > 0,
    `${label}: wheel did not change window.scrollY (${afterWheel}).`
  );
  const scrolled = await metrics(page);
  assert(
    scrolled.appScrollTop === 0,
    `${label}: .mc-app scrolled internally (${scrolled.appScrollTop}).`
  );

  const sticky = await page.evaluate(() => {
    const header = document.querySelector('.mc-header');
    if (!header) {
      throw new Error('Desktop sticky header is missing.');
    }
    return {
      top: header.getBoundingClientRect().top,
      position: getComputedStyle(header).position,
    };
  });
  assert(
    sticky.position === 'sticky',
    `${label}: header is not sticky (${sticky.position}).`
  );
  assert(
    Math.abs(sticky.top) <= 1,
    `${label}: header did not stay pinned after scrolling (top ${sticky.top}).`
  );

  await windowScrollTo(page, 0);
  const top = await metrics(page);
  assert(
    top.scrollY === 0,
    `${label}: document did not return to the top (${top.scrollY}).`
  );

  await context.close();
  return { court, scrollMetrics, afterWheel, layout };
}

let browser = null;
let previewChild = null;

try {
  previewChild = await ensurePreview();
  const hallKey = await readHallStorageKey();
  browser = await chromium.launch();

  const mobile = await checkMobileFeed(browser);
  const enterCourt = await checkEnterCourtThenFeed(browser);
  const desktop = await checkDesktop(browser, hallKey);

  assert(
    pageErrors.length === 0,
    `Uncaught page errors: ${pageErrors.join(' | ')}`
  );
  assert(
    consoleErrors.length === 0,
    `Console errors: ${consoleErrors.join(' | ')}`
  );

  console.log('DOCUMENT SCROLL E2E PASS');
  console.log(
    `390x844 feed: Hall auto-open locked body scrolling, close restored it; .mc-app overflowY=${mobile.initial.appOverflowY}, appScrollTop=${mobile.initial.appScrollTop}; wheel window.scrollY=${Math.round(mobile.afterWheel)}; touch window.scrollY=${Math.round(mobile.afterTouch)}.`
  );
  console.log(
    `390x844 feed: reached max scroll ${Math.round(mobile.bottom.maxScroll)}; footer ${Math.round(mobile.bottom.footerBottom)} <= nav top ${Math.round(mobile.bottom.navTop)}; bottom nav pinned at ${Math.round(mobile.bottom.navBottom)} of ${mobile.bottom.innerHeight}; no horizontal overflow (${mobile.bottom.scrollWidth} <= ${mobile.bottom.innerWidth}).`
  );
  console.log(
    `390x844: Enter Court from Hall closed cleanly, then feed scrolled to window.scrollY=${Math.round(enterCourt.afterEnterWheel)} and max scroll ${Math.round(enterCourt.bottom.maxScroll)}.`
  );
  console.log(
    `1440x900: .mc-app overflowY=${desktop.court.appOverflowY}, clientHeight=${desktop.court.appClientHeight}; document wheel scrollY=${Math.round(desktop.afterWheel)}; header sticky; side stack visible; bottom nav hidden; two-column grid; no horizontal overflow.`
  );
  console.log('Console errors: none. Page errors: none.');
} catch (error) {
  console.error(
    `DOCUMENT SCROLL E2E FAIL: ${
      error instanceof Error ? error.message : String(error)
    }`
  );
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