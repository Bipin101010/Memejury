import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4173';
const VIEWPORT = { width: 390, height: 844 };
const BACKDROP_POINT = { x: 4, y: 4 };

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

async function bodyOverflow(page) {
  return page.evaluate(() => document.body.style.overflow);
}

async function windowScrollY(page) {
  return page.evaluate(() => {
    return window.scrollY;
  });
}

async function wheelScroll(page, delta, point) {
  const at = point ?? { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, delta);
  await sleep(350);
  return windowScrollY(page);
}

async function programmaticScroll(page, top) {
  await page.evaluate((y) => {
    window.scrollTo(0, y);
  }, top);
  await sleep(250);
  return windowScrollY(page);
}
async function waitForHallOpen(page, label) {
  const hall = page.locator('.mc-hall');
  await hall
    .waitFor({ state: 'visible', timeout: 8000 })
    .catch(() => undefined);
  assert(
    (await hall.count()) > 0,
    `${label}: Hall of Fame did not auto-open for the scroll-lock check.`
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
  await sleep(150);
}

async function assertClosedHall(page, label) {
  await sleep(600);
  assert(
    (await page.locator('.mc-hall').count()) === 0,
    `${label}: Hall of Fame rendered while its seen marker was present.`
  );
  await assertUnlocked(page, label);
}

async function assertLocked(page, label) {
  const overflow = await bodyOverflow(page);
  assert(
    overflow === 'hidden',
    `${label}: body overflow while a modal is open was "${overflow}", expected "hidden".`
  );
  const start = await windowScrollY(page);
  const afterDown = await wheelScroll(page, 1200, BACKDROP_POINT);
  const afterUp = await wheelScroll(page, -1200, BACKDROP_POINT);
  assert(
    afterDown === start && afterUp === start,
    `${label}: wheel changed document scroll while a modal was open (window.scrollY ${start} -> ${afterDown} / ${afterUp}).`
  );
}

async function assertUnlocked(page, label) {
  const overflow = await bodyOverflow(page);
  assert(
    overflow !== 'hidden',
    `${label}: body overflow stayed "${overflow}" after the modal closed.`
  );
  await programmaticScroll(page, 0);
  const afterProgrammatic = await programmaticScroll(page, 700);
  assert(
    afterProgrammatic > 0,
    `${label}: programmatic scroll did not move the document after close (window.scrollY ${afterProgrammatic}).`
  );
  await programmaticScroll(page, 0);
  const afterWheel = await wheelScroll(page, 1000, BACKDROP_POINT);
  assert(
    afterWheel > 0,
    `${label}: wheel scroll did not move the document after close (window.scrollY ${afterWheel}).`
  );
  await programmaticScroll(page, 0);
}

async function checkVerdictScrollLock(browser) {
  const label = 'verdict ceremony';
  const context = await browser.newContext({ viewport: VIEWPORT });
  const page = await context.newPage();
  attachErrors(page, label);

  await page.route('**/api/case', async (route) => {
    const response = await route.fetch();
    const payload = await response.json();
    const previous = payload.previous;
    if (previous === null || previous === undefined) {
      await route.fulfill({ response, json: payload });
      return;
    }
    const champion = {
      id: 'scroll-lock-champion',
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
          id: 'scroll-lock-runner-up',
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

  await page.goto(`${BASE}/game.html?screen=court`, {
    waitUntil: 'domcontentloaded',
  });
  await waitFor(`${label}: header`, () =>
    page.locator('.mc-header__name').isVisible()
  );

  const hall = await waitForHallOpen(page, label);
  await closeHall(page, hall, label);
  await assertUnlocked(page, `${label} before opening`);

  await page
    .getByTestId('bottom-nav')
    .getByRole('button', { name: 'Previous' })
    .click();
  await waitFor(`${label}: view verdict trigger`, () =>
    page.getByRole('button', { name: 'View verdict' }).isVisible()
  );
  await page.getByRole('button', { name: 'View verdict' }).click();
  await waitFor(`${label}: ceremony`, () =>
    page.locator('.mc-verdict-backdrop').isVisible()
  );
  await assertLocked(page, label);
  await page.getByRole('button', { name: 'Close verdict ceremony' }).click();
  await waitFor(
    `${label}: close`,
    async () => (await page.locator('.mc-verdict-backdrop').count()) === 0
  );
  await assertUnlocked(page, label);

  await context.close();
}

let browser = null;
let previewChild = null;

try {
  previewChild = await ensurePreview();
  const hallStorageKey = await readHallStorageKey();
  browser = await chromium.launch();

  for (const screen of [
    { label: 'homepage', query: '?screen=court' },
    { label: 'feed', query: '?screen=gallery' },
  ]) {
    const closedContext = await browser.newContext({ viewport: VIEWPORT });
    await closedContext.addInitScript((key) => {
      try {
        window.sessionStorage.setItem(key, '1');
      } catch {
        // Session storage can be unavailable; the assertion below still runs.
      }
    }, hallStorageKey);
    const closedPage = await closedContext.newPage();
    attachErrors(closedPage, `${screen.label} closed at load`);
    await closedPage.goto(`${BASE}/game.html${screen.query}`, {
      waitUntil: 'domcontentloaded',
    });
    await waitFor(`${screen.label} closed-at-load header`, () =>
      closedPage.locator('.mc-header__name').isVisible()
    );
    await assertClosedHall(closedPage, `${screen.label} (Hall closed at load)`);
    await closedContext.close();

    const context = await browser.newContext({ viewport: VIEWPORT });
    const page = await context.newPage();
    attachErrors(page, screen.label);
    await page.goto(`${BASE}/game.html${screen.query}`, {
      waitUntil: 'domcontentloaded',
    });
    await waitFor(`${screen.label} header`, () =>
      page.locator('.mc-header__name').isVisible()
    );

    const hall = await waitForHallOpen(page, screen.label);
    await assertLocked(page, screen.label);
    await closeHall(page, hall, screen.label);
    await assertUnlocked(page, screen.label);

    await page.evaluate(() => window.sessionStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitFor(`${screen.label} header after clearing storage`, () =>
      page.locator('.mc-header__name').isVisible()
    );
    const reopenedHall = await waitForHallOpen(
      page,
      `${screen.label} (reopened)`
    );
    await assertLocked(page, `${screen.label} (reopened)`);
    await closeHall(page, reopenedHall, `${screen.label} (reopened)`);
    await assertUnlocked(page, `${screen.label} (reopened)`);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitFor(`${screen.label} header after final reload`, () =>
      page.locator('.mc-header__name').isVisible()
    );
    await assertClosedHall(page, `${screen.label} (Hall closed after seen)`);

    await programmaticScroll(page, 0);
    await page
      .locator('.mc-footer')
      .getByRole('button', { name: 'Practice docket' })
      .evaluate((button) => button.click());
    await waitFor(`${screen.label}: practice docket`, () =>
      page.locator('.mc-tour-backdrop').isVisible()
    );
    await assertLocked(page, `${screen.label} practice docket`);
    await page.getByRole('button', { name: 'Close practice docket' }).click();
    await waitFor(
      `${screen.label}: practice docket close`,
      async () => (await page.locator('.mc-tour-backdrop').count()) === 0
    );
    await assertUnlocked(page, `${screen.label} practice docket`);

    if (screen.query.includes('court')) {
      await page.getByTestId('composer-bar').click();
      await waitFor(`${screen.label}: composer modal`, () =>
        page.getByTestId('composer-modal').isVisible()
      );
      assert(
        (await bodyOverflow(page)) !== 'hidden',
        `${screen.label}: composer modal gained a body scroll lock; it has none by design.`
      );
      await page.getByRole('button', { name: 'Close composer' }).click();
      await waitFor(
        `${screen.label}: composer close`,
        async () => (await page.getByTestId('composer-modal').count()) === 0
      );
      await assertUnlocked(page, `${screen.label} composer`);
    }

    const otherModals = await page.evaluate(() => ({
      certificate: document.querySelector('.mc-cert') !== null,
      tour: document.querySelector('.mc-tour-backdrop') !== null,
      verdict: document.querySelector('.mc-verdict-backdrop') !== null,
      composer:
        document.querySelector('[data-testid="composer-modal"]') !== null,
    }));
    assert(
      !otherModals.certificate &&
        !otherModals.tour &&
        !otherModals.verdict &&
        !otherModals.composer,
      `${screen.label}: another modal is still mounted while closed: ${JSON.stringify(
        otherModals
      )}`
    );

    await context.close();
  }

  await checkVerdictScrollLock(browser);

  assert(
    pageErrors.length === 0,
    `Uncaught page errors: ${pageErrors.join(' | ')}`
  );
  assert(
    consoleErrors.length === 0,
    `Console errors: ${consoleErrors.join(' | ')}`
  );

  console.log('SCROLL LOCK E2E PASS');
  console.log(
    '390x844: Hall closed at load -> body overflow not hidden; document scrolls (wheel + programmatic).'
  );
  console.log(
    '390x844: Hall open -> body overflow hidden, document wheel scroll blocked; close -> restored.'
  );
  console.log(
    'Checked screens: homepage (?screen=court) and feed (?screen=gallery).'
  );
  console.log(
    'Practice docket and verdict ceremony: lock while open, restore on close.'
  );
  console.log(
    'Composer modal: no body scroll lock by design; open/close leaves overflow restored.'
  );
  console.log(
    'Other closed modals: certificate, tour, verdict, composer not mounted.'
  );
  console.log('Console errors: none. Page errors: none.');
} catch (error) {
  console.error(
    `SCROLL LOCK E2E FAIL: ${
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
