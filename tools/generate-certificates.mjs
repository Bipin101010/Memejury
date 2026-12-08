import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_DIR = path.resolve(SCRIPT_DIR, '..');
const OUT_DIR = path.join(PROJECT_DIR, 'assets', 'certificates');
const BADGE_SOURCE = path.join(
  PROJECT_DIR,
  'src',
  'client',
  'components',
  'TitleBadge.tsx'
);
const EXPORT_WIDTH = 1182;
const EXPORT_HEIGHT = 2008;

const SAMPLE = {
  username: 'u/TemplatePlayer',
  caption: "When the group chat says 'no memes' but you already posted three.",
  caseTitle: 'Sample Case',
  sessionLabel: 'Sample Session',
  dateLabel: 'Dec 6, 2026',
};

function pointsPath(points) {
  let path = '';
  points.forEach((point, index) => {
    const command = index === 0 ? 'M' : 'L';
    path += `${command}${point[0].toFixed(2)} ${point[1].toFixed(2)} `;
  });
  return `${path.trim()} Z`;
}

function radialPoints(count, radius, start = -Math.PI / 2) {
  const points = [];
  for (let index = 0; index < count; index += 1) {
    const angle = start + (index * Math.PI * 2) / count;
    points.push([
      50 + Math.cos(angle) * radius,
      50 + Math.sin(angle) * radius,
    ]);
  }
  return points;
}

function starPoints(spikes, outer, inner) {
  const points = [];
  const count = spikes * 2;
  for (let index = 0; index < count; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / spikes;
    const radius = index % 2 === 0 ? outer : inner;
    points.push([
      50 + Math.cos(angle) * radius,
      50 + Math.sin(angle) * radius,
    ]);
  }
  return points;
}

function petalPath(lobes, baseRadius, amplitude) {
  const steps = 144;
  const points = [];
  for (let index = 0; index < steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2;
    const radius = baseRadius + amplitude * Math.cos(lobes * angle);
    points.push([
      50 + Math.cos(angle) * radius,
      50 + Math.sin(angle) * radius,
    ]);
  }
  return pointsPath(points);
}

function extractLiteral(source, name) {
  const marker = `const ${name}`;
  const markerIndex = source.indexOf(marker);
  if (markerIndex === -1) {
    throw new Error(`Could not find ${name} in TitleBadge.tsx`);
  }
  const assignment = source.indexOf('= {', markerIndex);
  if (assignment === -1) {
    throw new Error(`Could not find the ${name} literal`);
  }
  const start = source.indexOf('{', assignment);
  const end = source.indexOf('\n};', start);
  if (end === -1) {
    throw new Error(`Could not find the end of ${name}`);
  }
  return source.slice(start, end + 2);
}

const badgeSource = await readFile(BADGE_SOURCE, 'utf8');
const sealLiteral = extractLiteral(badgeSource, 'SEAL_PATHS');
const iconLiteral = extractLiteral(badgeSource, 'TITLE_ICON_PATHS');
const lookLiteral = extractLiteral(badgeSource, 'TITLE_BADGE_LOOKS');

const SEAL_PATHS = new Function(
  'pointsPath',
  'radialPoints',
  'starPoints',
  'petalPath',
  `return (${sealLiteral})`
)(pointsPath, radialPoints, starPoints, petalPath);
const TITLE_ICON_PATHS = new Function(`return (${iconLiteral})`)();
const TITLE_BADGE_LOOKS = new Function(`return (${lookLiteral})`)();

const TITLES = [
  ['Meme God', 'meme-god'],
  ['Aura Overlord', 'aura-overlord'],
  ['Aura Demon', 'aura-demon'],
  ['Aura King', 'aura-king'],
  ['Rizz Judge', 'rizz-judge'],
  ['Savage Supreme', 'savage-supreme'],
  ['Aura Farmer', 'aura-farmer'],
  ['Aura Merchant', 'aura-merchant'],
  ['Chaos Lawyer', 'chaos-lawyer'],
  ['Courtroom Regular', 'courtroom-regular'],
  ['Petitioner', 'petitioner'],
];
function renderCertificateInPage(payload) {
  const { certificate, look, sealPath, iconMarks } = payload;
  const SERIF = 'Georgia, "Times New Roman", serif';
  const SANS = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  const PAPER = '#f6ecd8';
  const INK = '#241711';
  const INK_SOFT = '#4a3428';
  const INK_FAINT = '#7a6252';
  const GOLD = '#c08a2e';
  const GOLD_DIM = '#8a6520';
  const TEAL = '#1f6b66';
  const OXBLOOD = '#6e1d24';

  function drawRoundedRect(ctx, x, y, width, height, radius) {
    const safeRadius = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    ctx.moveTo(x + safeRadius, y);
    ctx.lineTo(x + width - safeRadius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
    ctx.lineTo(x + width, y + height - safeRadius);
    ctx.quadraticCurveTo(
      x + width,
      y + height,
      x + width - safeRadius,
      y + height
    );
    ctx.lineTo(x + safeRadius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
    ctx.lineTo(x, y + safeRadius);
    ctx.quadraticCurveTo(x, y, x + safeRadius, y);
    ctx.closePath();
  }

  function drawDiamond(ctx, x, y, size, color) {
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size * 0.72, y);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size * 0.72, y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawTrackedText(ctx, text, x, y, tracking, align) {
    const characters = [...text];
    if (characters.length === 0) {
      return;
    }
    const widths = characters.map(
      (character) => ctx.measureText(character).width
    );
    let total = 0;
    widths.forEach((width) => {
      total += width;
    });
    total += tracking * Math.max(0, characters.length - 1);

    let cursor = x;
    if (align === 'center') {
      cursor = x - total / 2;
    } else if (align === 'right') {
      cursor = x - total;
    }

    const previousAlign = ctx.textAlign;
    ctx.textAlign = 'left';
    characters.forEach((character, index) => {
      ctx.fillText(character, cursor, y);
      cursor += (widths[index] ?? 0) + tracking;
    });
    ctx.textAlign = previousAlign;
  }

  function wrapText(ctx, text, maxWidth) {
    const paragraphs = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n');
    const lines = [];

    for (const paragraph of paragraphs) {
      const words = paragraph
        .trim()
        .replace(/[ \t]+/g, ' ')
        .split(' ')
        .filter((word) => word.length > 0);

      if (words.length === 0) {
        lines.push('');
        continue;
      }

      let current = '';
      for (const word of words) {
        const candidate = current.length === 0 ? word : `${current} ${word}`;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
          continue;
        }
        if (current.length > 0) {
          lines.push(current);
        }
        let chunk = '';
        for (const character of word) {
          const next = chunk + character;
          if (chunk.length > 0 && ctx.measureText(next).width > maxWidth) {
            lines.push(chunk);
            chunk = character;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      }
      if (current.length > 0) {
        lines.push(current);
      }
    }

    return lines.length > 0 ? lines : [''];
  }

  function drawWrappedText(
    ctx,
    text,
    x,
    y,
    maxWidth,
    lineHeight,
    maxLines,
    align
  ) {
    const lines = wrapText(ctx, text, maxWidth);
    const limit = Math.max(1, Math.floor(maxLines));
    const shown = lines.slice(0, limit);

    if (lines.length > limit && shown.length > 0) {
      const lastIndex = shown.length - 1;
      const lastLine = shown[lastIndex];
      if (lastLine !== undefined) {
        let clipped = `${lastLine}\u2026`;
        while (
          clipped.length > 1 &&
          ctx.measureText(clipped).width > maxWidth
        ) {
          clipped = `${clipped.slice(0, -2)}\u2026`;
        }
        shown[lastIndex] = clipped;
      }
    }

    const previousAlign = ctx.textAlign;
    ctx.textAlign = align;
    shown.forEach((line, index) => {
      ctx.fillText(line, x, y + index * lineHeight);
    });
    ctx.textAlign = previousAlign;

    return shown.length;
  }

  function drawFittedLine(
    ctx,
    text,
    x,
    y,
    maxWidth,
    startSize,
    minSize,
    family,
    weight
  ) {
    let size = startSize;
    ctx.font = `${weight} ${size}px ${family}`;
    while (size > minSize && ctx.measureText(text).width > maxWidth) {
      size -= 1;
      ctx.font = `${weight} ${size}px ${family}`;
    }
    ctx.fillText(text, x, y);
  }

  function drawIconMarks(ctx, marks, color) {
    for (const mark of marks) {
      const path = new Path2D(mark.d);
      if (mark.mode === 'fill') {
        ctx.fillStyle = color;
        ctx.fill(path);
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = mark.strokeWidth ?? 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke(path);
      }
    }
  }

  function drawTitleSeal(ctx, badgeLook, centerX, centerY, radius) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale((radius * 2) / 100, (radius * 2) / 100);
    ctx.translate(-50, -50);

    const seal = new Path2D(sealPath);
    const gradient = ctx.createRadialGradient(40, 32, 8, 50, 50, 56);
    gradient.addColorStop(0, badgeLook.accentLight);
    gradient.addColorStop(0.55, badgeLook.accent);
    gradient.addColorStop(1, badgeLook.accentDark);

    ctx.save();
    ctx.shadowColor = 'rgba(36, 23, 17, 0.26)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = gradient;
    ctx.fill(seal);
    ctx.restore();

    ctx.lineWidth = 2;
    ctx.strokeStyle = badgeLook.accentDark;
    ctx.stroke(seal);

    ctx.beginPath();
    ctx.arc(50, 50, 40.5, 0, Math.PI * 2);
    ctx.setLineDash([1.6, 2.6]);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = badgeLook.accentLight;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(50, 50, 34, 0, Math.PI * 2);
    ctx.fillStyle = badgeLook.paper;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = badgeLook.accentLight;
    ctx.stroke();

    ctx.save();
    ctx.translate(50, 50);
    ctx.scale(0.62, 0.62);
    ctx.translate(-50, -50);
    drawIconMarks(ctx, iconMarks, badgeLook.glyph);
    ctx.restore();

    ctx.restore();
  }

  function drawCourtSeal(ctx, centerX, centerY, radius) {
    ctx.save();
    ctx.translate(centerX, centerY);

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(110, 29, 36, 0.07)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, radius * 0.045);
    ctx.strokeStyle = OXBLOOD;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1, radius * 0.022);
    ctx.strokeStyle = 'rgba(110, 29, 36, 0.82)';
    ctx.stroke();

    drawDiamond(ctx, 0, -radius * 0.54, radius * 0.13, OXBLOOD);

    ctx.fillStyle = OXBLOOD;
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(radius * 0.25)}px ${SERIF}`;
    ctx.fillText('MEME', 0, radius * 0.14);
    ctx.fillText('COURT', 0, radius * 0.42);

    ctx.font = `700 ${Math.max(8, Math.round(radius * 0.14))}px ${SANS}`;
    drawTrackedText(
      ctx,
      'SEAL',
      0,
      radius * 0.63,
      Math.max(1, radius * 0.03),
      'center'
    );

    ctx.restore();
  }
  const width = 1182;
  const height = 2008;
  const canvas = document.getElementById('certificate');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.clearRect(0, 0, width, height);

  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, '#fbf3e2');
  background.addColorStop(0.54, PAPER);
  background.addColorStop(1, '#e4cfa7');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  const tint = ctx.createRadialGradient(
    width * 0.16,
    80,
    20,
    width * 0.16,
    80,
    760
  );
  tint.addColorStop(0, look.accentLight);
  tint.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(36, 23, 17, 0.035)';
  for (let y = 18; y < height; y += 18) {
    ctx.fillRect(0, y, width, 1);
  }
  ctx.fillStyle = 'rgba(36, 23, 17, 0.02)';
  for (let x = 18; x < width; x += 18) {
    ctx.fillRect(x, 0, 1, height);
  }
  ctx.restore();

  ctx.save();
  ctx.translate(width / 2, height * 0.52);
  ctx.rotate(-Math.PI / 5.2);
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = OXBLOOD;
  ctx.font = `700 180px ${SANS}`;
  drawTrackedText(ctx, 'TEMPLATE', 0, 0, 14, 'center');
  ctx.restore();

  ctx.save();
  ctx.lineWidth = 12;
  ctx.strokeStyle = GOLD_DIM;
  ctx.strokeRect(44, 44, width - 88, height - 88);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.strokeRect(64, 64, width - 128, height - 128);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(36, 23, 17, 0.28)';
  ctx.strokeRect(76, 76, width - 152, height - 152);
  drawDiamond(ctx, 64, 64, 10, GOLD);
  drawDiamond(ctx, width - 64, 64, 10, GOLD);
  drawDiamond(ctx, 64, height - 64, 10, GOLD);
  drawDiamond(ctx, width - 64, height - 64, 10, GOLD);
  ctx.restore();

  const stripX = 96;
  const stripY = 104;
  const stripWidth = width - 192;
  const stripHeight = 112;
  const stripGradient = ctx.createLinearGradient(
    stripX,
    stripY,
    stripX + stripWidth,
    stripY
  );
  stripGradient.addColorStop(0, look.accentDark);
  stripGradient.addColorStop(0.5, look.accent);
  stripGradient.addColorStop(1, look.accentDark);

  ctx.save();
  drawRoundedRect(ctx, stripX, stripY, stripWidth, stripHeight, 12);
  ctx.fillStyle = stripGradient;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = look.accentDark;
  ctx.stroke();

  ctx.fillStyle = look.glyph;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 3;
  ctx.font = `700 28px ${SANS}`;
  drawTrackedText(
    ctx,
    'SAMPLE CERTIFICATE \u00b7 TEMPLATE',
    width / 2,
    stripY + stripHeight / 2 + 10,
    4.4,
    'center'
  );
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  drawDiamond(ctx, stripX + 34, stripY + stripHeight / 2, 9, look.glyph);
  drawDiamond(
    ctx,
    stripX + stripWidth - 34,
    stripY + stripHeight / 2,
    9,
    look.glyph
  );
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = `700 44px ${SERIF}`;
  drawTrackedText(ctx, 'MEMEJURY', width / 2, 304, 10, 'center');

  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 17px ${SANS}`;
  drawTrackedText(
    ctx,
    'EARNED TITLE SERIES \u00b7 DESIGN TEMPLATE',
    width / 2,
    342,
    4.2,
    'center'
  );

  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 202, 372);
  ctx.lineTo(width / 2 + 202, 372);
  ctx.stroke();
  drawDiamond(ctx, width / 2, 372, 8, GOLD);

  drawTitleSeal(ctx, look, 286, 690, 168);

  const stampX = 126;
  const stampY = 902;
  const stampWidth = 320;
  const stampHeight = 172;
  ctx.save();
  drawRoundedRect(ctx, stampX, stampY, stampWidth, stampHeight, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = look.accentDark;
  ctx.stroke();
  drawRoundedRect(
    ctx,
    stampX + 7,
    stampY + 7,
    stampWidth - 14,
    stampHeight - 14,
    7
  );
  ctx.lineWidth = 1;
  ctx.strokeStyle = look.accent;
  ctx.stroke();

  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 13px ${SANS}`;
  drawTrackedText(
    ctx,
    'EARNED TITLE \u00b7 SAMPLE',
    stampX + stampWidth / 2,
    stampY + 35,
    3.2,
    'center'
  );

  ctx.fillStyle = INK;
  ctx.font = `700 31px ${SERIF}`;
  drawWrappedText(
    ctx,
    certificate.title,
    stampX + stampWidth / 2,
    stampY + 82,
    stampWidth - 38,
    36,
    2,
    'center'
  );
  ctx.restore();

  ctx.fillStyle = INK_FAINT;
  ctx.font = `700 12px ${SANS}`;
  drawTrackedText(ctx, 'TEMPLATE', 286, 1108, 3.2, 'center');

  ctx.fillStyle = INK_SOFT;
  ctx.font = `600 20px ${SERIF}`;
  drawWrappedText(
    ctx,
    'Design asset \u00b7 not an award',
    286,
    1140,
    300,
    24,
    2,
    'center'
  );

  const contentX = 540;
  const contentMax = 556;

  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 14px ${SANS}`;
  drawTrackedText(ctx, 'AWARDED TO', contentX, 508, 3.6, 'left');

  ctx.fillStyle = INK;
  drawFittedLine(
    ctx,
    certificate.username,
    contentX,
    558,
    contentMax,
    38,
    26,
    SERIF,
    '700'
  );

  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 14px ${SANS}`;
  drawTrackedText(ctx, 'THE MEME', contentX, 648, 3.6, 'left');

  ctx.fillStyle = INK;
  ctx.font = `600 53px ${SERIF}`;
  drawWrappedText(
    ctx,
    certificate.caption,
    contentX,
    708,
    contentMax,
    63,
    5,
    'left'
  );

  const statsY = 1112;
  const statsHeight = 140;
  const statGap = 12;
  const statWidth = (contentMax - statGap * 2) / 3;
  const stats = [
    { label: 'SESSION', value: 'SAMPLE', color: TEAL },
    { label: 'CASE', value: 'SAMPLE', color: GOLD_DIM },
    { label: 'STATUS', value: 'TEMPLATE', color: OXBLOOD },
  ];

  stats.forEach((stat, index) => {
    const x = contentX + index * (statWidth + statGap);
    drawRoundedRect(ctx, x, statsY, statWidth, statsHeight, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(36, 23, 17, 0.2)';
    ctx.stroke();
    ctx.fillStyle = stat.color;
    ctx.fillRect(x + 2, statsY + 2, statWidth - 4, 5);

    ctx.fillStyle = GOLD_DIM;
    ctx.font = `700 12px ${SANS}`;
    drawTrackedText(
      ctx,
      stat.label,
      x + statWidth / 2,
      statsY + 40,
      3,
      'center'
    );

    ctx.fillStyle = stat.color;
    ctx.font = `700 28px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(stat.value, x + statWidth / 2, statsY + 98);
  });

  ctx.strokeStyle = 'rgba(36, 23, 17, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(160, 1372);
  ctx.lineTo(width - 160, 1372);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 14px ${SANS}`;
  drawTrackedText(ctx, 'CASE FILE', width / 2, 1430, 4, 'center');

  ctx.fillStyle = INK;
  ctx.font = `700 40px ${SERIF}`;
  drawWrappedText(
    ctx,
    certificate.caseTitle,
    width / 2,
    1482,
    820,
    46,
    2,
    'center'
  );

  ctx.fillStyle = INK_FAINT;
  ctx.font = `700 15px ${SANS}`;
  drawTrackedText(
    ctx,
    `SESSION \u00b7 ${certificate.sessionLabel.toUpperCase()} \u00b7 ${certificate.dateLabel.toUpperCase()}`,
    width / 2,
    1598,
    3.2,
    'center'
  );

  drawCourtSeal(ctx, width / 2, 1712, 74);

  ctx.strokeStyle = 'rgba(36, 23, 17, 0.2)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(width / 2 - 291, 1848);
  ctx.lineTo(width / 2 + 291, 1848);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = INK_FAINT;
  ctx.font = `700 12px ${SANS}`;
  drawTrackedText(
    ctx,
    'DESIGN TEMPLATE \u00b7 SAMPLE ONLY \u00b7 NOT AN AWARD',
    width / 2,
    1892,
    2.6,
    'center'
  );

  return canvas.toDataURL('image/png');
}
function readPngSize(bytes) {
  const signature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  if (!bytes.subarray(0, 8).equals(signature)) {
    throw new Error('Not a PNG file');
  }
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

await mkdir(OUT_DIR, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];

try {
  const page = await browser.newPage();
  await page.setContent(
    `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#f6ecd8"><canvas id="certificate" width="${EXPORT_WIDTH}" height="${EXPORT_HEIGHT}"></canvas></body></html>`,
    { waitUntil: 'load' }
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
  });

  for (const [title, slug] of TITLES) {
    const look = TITLE_BADGE_LOOKS[title];
    if (look === undefined) {
      throw new Error(`Missing badge look for ${title}`);
    }
    const sealPath = SEAL_PATHS[look.shape];
    if (sealPath === undefined) {
      throw new Error(`Missing seal path for ${look.shape}`);
    }
    const iconMarks = TITLE_ICON_PATHS[look.icon];
    if (iconMarks === undefined) {
      throw new Error(`Missing icon path for ${look.icon}`);
    }

    const dataUrl = await page.evaluate(renderCertificateInPage, {
      certificate: {
        title,
        username: SAMPLE.username,
        caption: SAMPLE.caption,
        caseTitle: SAMPLE.caseTitle,
        sessionLabel: SAMPLE.sessionLabel,
        dateLabel: SAMPLE.dateLabel,
      },
      look,
      sealPath,
      iconMarks,
    });

    const prefix = 'data:image/png;base64,';
    if (!dataUrl.startsWith(prefix)) {
      throw new Error(`Unexpected data URL for ${title}`);
    }
    const bytes = Buffer.from(dataUrl.slice(prefix.length), 'base64');
    const size = readPngSize(bytes);
    if (size.width !== EXPORT_WIDTH || size.height !== EXPORT_HEIGHT) {
      throw new Error(
        `${title} rendered ${size.width}x${size.height}, expected ${EXPORT_WIDTH}x${EXPORT_HEIGHT}`
      );
    }

    const target = path.join(OUT_DIR, `${slug}.png`);
    await writeFile(target, bytes);
    const fileStat = await stat(target);
    const verification = readPngSize(await readFile(target));
    if (
      fileStat.size === 0 ||
      verification.width !== EXPORT_WIDTH ||
      verification.height !== EXPORT_HEIGHT
    ) {
      throw new Error(`Verification failed for ${target}`);
    }

    results.push({
      title,
      target,
      size: fileStat.size,
      width: verification.width,
      height: verification.height,
    });
  }
} finally {
  await browser.close();
}

for (const result of results) {
  const relative = path
    .relative(PROJECT_DIR, result.target)
    .split(path.sep)
    .join('/');
  console.log(
    `${relative} | ${result.title} | ${formatBytes(result.size)} | ${result.width}x${result.height}`
  );
}
console.log(
  `Generated and verified ${results.length} template certificates in ${OUT_DIR}`
);