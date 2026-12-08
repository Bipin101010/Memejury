import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_DIR = path.resolve(SCRIPT_DIR, '..');
const SOURCE_DIR = path.join(SCRIPT_DIR, 'demo-memes');
const OUT_DIR = path.join(PROJECT_DIR, 'assets', 'demo-memes');
const WIDTH = 1200;
const HEIGHT = 1200;

const MEMES = [
  { source: 'easy.svg', output: 'easy-first-try.png' },
  { source: 'medium.svg', output: 'medium-time-machine.png' },
  { source: 'hard.svg', output: 'hard-productivity-paradox.png' },
  { source: 'impossible.svg', output: 'impossible-router-lawsuit.png' },
  { source: 'judge.svg', output: 'judge-special-final-boss.png' },
];

const thumbnailMode = process.argv.includes('--thumbs');
const THUMB_DIR = path.join(PROJECT_DIR, 'tools', 'demo-memes', 'thumbs');

async function render(browser, source, output) {
  const svg = await readFile(path.join(SOURCE_DIR, source), 'utf8');
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:#000}
      svg{display:block}
    </style></head><body>${svg}</body></html>`,
    { waitUntil: 'load' }
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120);
  await page.screenshot({
    path: output,
    clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
  });
  await page.close();
}

async function renderThumb(browser, source, output) {
  const svg = await readFile(path.join(SOURCE_DIR, source), 'utf8');
  const page = await browser.newPage({
    viewport: { width: 400, height: 400 },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;width:400px;height:400px;overflow:hidden;background:#000}
      svg{display:block;width:400px;height:400px}
    </style></head><body>${svg}</body></html>`,
    { waitUntil: 'load' }
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120);
  await page.screenshot({ path: output, clip: { x: 0, y: 0, width: 400, height: 400 } });
  await page.close();
}

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
try {
  for (const meme of MEMES) {
    if (!existsSync(path.join(SOURCE_DIR, meme.source))) {
      console.warn(`skip missing ${meme.source}`);
      continue;
    }
    const output = path.join(OUT_DIR, meme.output);
    await render(browser, meme.source, output);
    console.log(`rendered ${meme.output}`);
  }
  if (thumbnailMode) {
    await mkdir(THUMB_DIR, { recursive: true });
    for (const meme of MEMES) {
      if (!existsSync(path.join(SOURCE_DIR, meme.source))) continue;
      const thumb = meme.output.replace('.png', '-400.png');
      await renderThumb(browser, meme.source, path.join(THUMB_DIR, thumb));
      console.log(`thumbnail ${thumb}`);
    }
  }
} finally {
  await browser.close();
}