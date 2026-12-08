import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { exhibitUrl, uploadExhibitData } from '../api';
import {
  getSealPath,
  getTitleBadgeLook,
  TITLE_ICON_PATHS,
  TitleBadge,
} from './TitleBadge';
import './CertificateModal.css';

export type CertificateData = {
  username: string;
  title: string;
  levelTitle: string;
  caption: string;
  caseTitle: string;
  dateKey: string;
  rank: number;
  wins: number;
  losses: number;
  netScore: number;
  isChampion: boolean;
  imageUrl?: string;
  imageAlt?: string;
};

export type CertificateModalProps = {
  open: boolean;
  data: CertificateData | null;
  onClose: () => void;
};

const EXPORT_WIDTH = 3508;
const EXPORT_HEIGHT = 2480;
const CERTIFICATE_MIME = 'image/png';
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

const BLACK = '#080807';
const BLACK_SOFT = '#12110e';
const GOLD = '#c8a24a';
const GOLD_BRIGHT = '#f0d488';
const GOLD_DIM = '#7d5f24';
const WHITE = '#f8f4e8';
const WHITE_DIM = '#b9b0a0';

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

type CertificateView = {
  username: string;
  title: string;
  levelTitle: string;
  caption: string;
  caseTitle: string;
  dateLabel: string;
  wins: number;
  losses: number;
  net: number;
  rank: string;
  isChampion: boolean;
  imageUrl?: string;
  imageAlt: string;
};

function formatCertificateDate(dateKey: string): string {
  const trimmed = dateKey.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match === null) {
    return trimmed.length > 0 ? trimmed : 'Daily Docket';
  }
  const yearText = match[1];
  const monthText = match[2];
  const dayText = match[3];
  if (
    yearText === undefined ||
    monthText === undefined ||
    dayText === undefined
  ) {
    return trimmed.length > 0 ? trimmed : 'Daily Docket';
  }
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return trimmed.length > 0 ? trimmed : 'Daily Docket';
  }
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (Number.isNaN(date.getTime())) {
    return trimmed.length > 0 ? trimmed : 'Daily Docket';
  }
  return DATE_FORMATTER.format(date);
}

function formatNet(net: number): string {
  if (!Number.isFinite(net)) {
    return '0';
  }
  const rounded = Math.round(net);
  if (rounded > 0) {
    return `+${rounded}`;
  }
  if (rounded < 0) {
    return `\u2212${Math.abs(rounded)}`;
  }
  return '0';
}

function formatRank(rank: number, isChampion: boolean): string {
  if (isChampion || (Number.isFinite(rank) && Math.round(rank) === 1)) {
    return '#1';
  }
  if (!Number.isFinite(rank) || rank <= 0) {
    return '\u2014';
  }
  return `#${Math.round(rank)}`;
}

function cleanUsername(username: string): string {
  const trimmed = username.trim().replace(/\s+/g, ' ');
  if (trimmed.length === 0) {
    return 'anonymous';
  }
  return trimmed.replace(/^u\//i, '');
}

function cleanCaption(caption: string): string {
  const trimmed = caption.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  return trimmed.length > 0 ? trimmed : 'No caption on file.';
}

function cleanCaseTitle(caseTitle: string): string {
  const trimmed = caseTitle.trim().replace(/\s+/g, ' ');
  return trimmed.length > 0 ? trimmed : 'Daily Docket';
}

function cleanImageAlt(imageAlt: string | undefined, username: string): string {
  const trimmed = imageAlt?.trim() ?? '';
  return trimmed.length > 0
    ? trimmed
    : `Winning meme by u/${cleanUsername(username)}`;
}

function buildView(data: CertificateData): CertificateView {
  const username = cleanUsername(data.username);
  const base: CertificateView = {
    username,
    title: data.title.trim().length > 0 ? data.title.trim() : 'Daily Champion',
    levelTitle: data.levelTitle.trim(),
    caption: cleanCaption(data.caption),
    caseTitle: cleanCaseTitle(data.caseTitle),
    dateLabel: formatCertificateDate(data.dateKey),
    wins: Math.max(0, Math.round(data.wins)),
    losses: Math.max(0, Math.round(data.losses)),
    net: Number.isFinite(data.netScore)
      ? Math.round(data.netScore)
      : Math.max(0, Math.round(data.wins)) -
        Math.max(0, Math.round(data.losses)),
    rank: formatRank(data.rank, data.isChampion),
    isChampion: data.isChampion,
    imageAlt: cleanImageAlt(data.imageAlt, username),
  };
  const imageUrl = exhibitUrl(data.imageUrl);
  if (imageUrl === undefined) {
    return base;
  }
  return { ...base, imageUrl };
}

function certificateShareText(data: CertificateData): string {
  return `MEMEJURY certificate: ${data.title} in ${cleanCaseTitle(
    data.caseTitle
  )}. Rank ${formatRank(data.rank, data.isChampion)} \u00b7 W ${Math.max(
    0,
    Math.round(data.wins)
  )} \u00b7 L ${Math.max(0, Math.round(data.losses))} \u00b7 net ${formatNet(
    data.netScore
  )}.`;
}

function certificateFilename(data: CertificateData): string {
  const serial =
    data.dateKey
      .trim()
      .replace(/[^a-z0-9-]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'certificate';
  const user =
    cleanUsername(data.username)
      .replace(/[^a-z0-9_-]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'player';
  return `memejury-${serial}-${user}.png`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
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

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.72, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * 0.72, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  align: 'left' | 'center' | 'right'
): void {
  const characters = [...text];
  if (characters.length === 0) {
    return;
  }
  const widths = characters.map((character) => ctx.measureText(character).width);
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

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');
  const lines: string[] = [];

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
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  align: 'left' | 'center' | 'right'
): number {
  const lines = wrapText(ctx, text, maxWidth);
  const limit = Math.max(1, Math.floor(maxLines));
  const shown = lines.slice(0, limit);

  if (lines.length > limit && shown.length > 0) {
    const lastIndex = shown.length - 1;
    const lastLine = shown[lastIndex];
    if (lastLine !== undefined) {
      let clipped = `${lastLine}\u2026`;
      while (clipped.length > 1 && ctx.measureText(clipped).width > maxWidth) {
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
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  startSize: number,
  minSize: number,
  family: string,
  weight: string
): void {
  let size = startSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  ctx.fillText(text, x, y);
}
function drawCrown(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  const half = size / 2;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - half, y + size * 0.22);
  ctx.lineTo(x - half * 0.82, y - size * 0.3);
  ctx.lineTo(x - half * 0.36, y + size * 0.02);
  ctx.lineTo(x, y - size * 0.42);
  ctx.lineTo(x + half * 0.36, y + size * 0.02);
  ctx.lineTo(x + half * 0.82, y - size * 0.3);
  ctx.lineTo(x + half, y + size * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - half * 0.88, y + size * 0.3, size * 0.88, size * 0.12);
  ctx.beginPath();
  ctx.arc(x - half * 0.82, y - size * 0.34, size * 0.055, 0, Math.PI * 2);
  ctx.arc(x, y - size * 0.47, size * 0.065, 0, Math.PI * 2);
  ctx.arc(x + half * 0.82, y - size * 0.34, size * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTrophy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  const cupWidth = size * 0.66;
  const cupHeight = size * 0.52;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(6, size * 0.045);
  ctx.beginPath();
  ctx.moveTo(x - cupWidth / 2, y - cupHeight / 2);
  ctx.lineTo(x + cupWidth / 2, y - cupHeight / 2);
  ctx.quadraticCurveTo(
    x + cupWidth / 2,
    y + cupHeight * 0.16,
    x,
    y + cupHeight * 0.22
  );
  ctx.quadraticCurveTo(
    x - cupWidth / 2,
    y + cupHeight * 0.16,
    x - cupWidth / 2,
    y - cupHeight / 2
  );
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(
    x - cupWidth * 0.6,
    y - cupHeight * 0.14,
    size * 0.17,
    Math.PI * 0.48,
    Math.PI * 1.52
  );
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(
    x + cupWidth * 0.6,
    y - cupHeight * 0.14,
    size * 0.17,
    -Math.PI * 0.52,
    Math.PI * 0.52
  );
  ctx.stroke();

  ctx.fillRect(x - size * 0.045, y + cupHeight * 0.18, size * 0.09, size * 0.2);
  ctx.fillRect(x - size * 0.2, y + size * 0.36, size * 0.4, size * 0.075);
  ctx.fillRect(x - size * 0.27, y + size * 0.43, size * 0.54, size * 0.055);
  ctx.restore();
}

function drawGavel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.42);
  ctx.fillStyle = color;
  ctx.fillRect(-size * 0.2, -size * 0.17, size * 0.4, size * 0.34);
  ctx.fillRect(size * 0.18, -size * 0.035, size * 0.5, size * 0.07);
  ctx.restore();
}

function drawTitleBadge(
  ctx: CanvasRenderingContext2D,
  title: string,
  centerX: number,
  centerY: number,
  radius: number
): void {
  const look = getTitleBadgeLook(title);
  const seal = new Path2D(getSealPath(look.shape));
  const scale = (Math.max(1, radius) * 2) / 100;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);
  ctx.translate(-50, -50);

  const gradient = ctx.createRadialGradient(38, 28, 3, 50, 50, 66);
  gradient.addColorStop(0, look.accentLight);
  gradient.addColorStop(0.55, look.accent);
  gradient.addColorStop(1, look.accentDark);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = gradient;
  ctx.fill(seal);
  ctx.restore();

  ctx.lineWidth = 2;
  ctx.strokeStyle = look.accentDark;
  ctx.lineJoin = 'round';
  ctx.stroke(seal);

  ctx.beginPath();
  ctx.arc(50, 50, 40.5, 0, Math.PI * 2);
  ctx.setLineDash([1.6, 2.6]);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = look.accentLight;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(50, 50, 34, 0, Math.PI * 2);
  ctx.fillStyle = look.paper;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = look.accentLight;
  ctx.stroke();

  ctx.save();
  ctx.translate(50, 50);
  ctx.scale(0.62, 0.62);
  ctx.translate(-50, -50);
  for (const mark of TITLE_ICON_PATHS[look.icon]) {
    const markPath = new Path2D(mark.d);
    if (mark.mode === 'fill') {
      ctx.fillStyle = look.glyph;
      ctx.fill(markPath);
    } else {
      ctx.strokeStyle = look.glyph;
      ctx.lineWidth = mark.strokeWidth ?? 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(markPath);
    }
  }
  ctx.restore();

  ctx.restore();
}

function drawImageContained(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number
): void {
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return;
  }
  const scale = Math.min(width / naturalWidth, height / naturalHeight);
  const drawWidth = naturalWidth * scale;
  const drawHeight = naturalHeight * scale;
  const drawX = x + (width - drawWidth) / 2;
  const drawY = y + (height - drawHeight) / 2;
  ctx.save();
  drawRoundedRect(ctx, x, y, width, height, 18);
  ctx.clip();
  ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  ctx.restore();
}

function drawCertificate(
  ctx: CanvasRenderingContext2D,
  data: CertificateData,
  image: HTMLImageElement | null
): void {
  const width = EXPORT_WIDTH;
  const height = EXPORT_HEIGHT;
  const view = buildView(data);
  const sealText = view.isChampion
    ? 'OFFICIAL MEMEJURY CHAMPION'
    : 'OFFICIAL MEMEJURY FINALIST';

  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = BLACK;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.15,
    120,
    width * 0.5,
    height * 0.15,
    width * 0.72
  );
  glow.addColorStop(0, 'rgba(200, 162, 74, 0.2)');
  glow.addColorStop(0.45, 'rgba(200, 162, 74, 0.06)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.lineWidth = 10;
  ctx.strokeStyle = GOLD;
  ctx.strokeRect(88, 88, width - 176, height - 176);
  ctx.lineWidth = 2;
  ctx.strokeStyle = GOLD_DIM;
  ctx.strokeRect(112, 112, width - 224, height - 224);
  drawDiamond(ctx, 112, 112, 15, GOLD_BRIGHT);
  drawDiamond(ctx, width - 112, 112, 15, GOLD_BRIGHT);
  drawDiamond(ctx, 112, height - 112, 15, GOLD_BRIGHT);
  drawDiamond(ctx, width - 112, height - 112, 15, GOLD_BRIGHT);
  ctx.restore();

  drawCrown(ctx, 206, 202, 88, GOLD_BRIGHT);
  ctx.textAlign = 'left';
  ctx.fillStyle = WHITE;
  ctx.font = `700 116px ${SERIF}`;
  drawTrackedText(ctx, 'MEMEJURY', 198, 344, 15, 'left');
  ctx.fillStyle = GOLD;
  ctx.font = `700 33px ${SANS}`;
  drawTrackedText(
    ctx,
    'EVERY MEME DESERVES A VERDICT',
    202,
    398,
    5.4,
    'left'
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = WHITE_DIM;
  ctx.font = `700 24px ${SANS}`;
  drawTrackedText(ctx, 'DAILY DOCKET', width - 198, 254, 4.5, 'right');
  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 22px ${SANS}`;
  drawTrackedText(
    ctx,
    'CERTIFICATE OF VERDICT',
    width - 198,
    298,
    3.6,
    'right'
  );

  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(198, 444);
  ctx.lineTo(width - 198, 444);
  ctx.stroke();

  const leftX = 198;
  const leftWidth = 1760;
  ctx.textAlign = 'left';

  ctx.fillStyle = GOLD;
  ctx.font = `700 32px ${SANS}`;
  drawTrackedText(ctx, sealText, leftX, 566, 6.2, 'left');

  ctx.fillStyle = WHITE;
  drawFittedLine(
    ctx,
    `RANK ${view.rank}`,
    leftX,
    704,
    leftWidth,
    96,
    62,
    SERIF,
    '700'
  );

  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 23px ${SANS}`;
  drawTrackedText(ctx, 'AWARDED TO', leftX, 810, 4, 'left');

  ctx.fillStyle = WHITE;
  drawFittedLine(
    ctx,
    `u/${view.username}`,
    leftX,
    902,
    leftWidth,
    84,
    48,
    SERIF,
    '700'
  );

  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 21px ${SANS}`;
  drawTrackedText(ctx, 'EARNED TITLE', leftX, 982, 3.8, 'left');
  drawTitleBadge(ctx, view.title, leftX + 54, 1054, 54);
  ctx.fillStyle = WHITE_DIM;
  ctx.font = `600 40px ${SERIF}`;
  drawWrappedText(
    ctx,
    view.levelTitle.length > 0
      ? `${view.title} \u00b7 ${view.levelTitle}`
      : view.title,
    leftX + 128,
    1034,
    leftWidth - 128,
    48,
    2,
    'left'
  );

  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 21px ${SANS}`;
  drawTrackedText(ctx, 'WINNING MEME', leftX, 1154, 3.8, 'left');
  ctx.fillStyle = WHITE;
  ctx.font = `600 56px ${SERIF}`;
  drawWrappedText(
    ctx,
    view.caption,
    leftX,
    1224,
    leftWidth,
    67,
    5,
    'left'
  );

  const statsY = 1660;
  const statsHeight = 172;
  const statGap = 18;
  const statWidth = (leftWidth - statGap * 3) / 4;
  const stats: ReadonlyArray<{ label: string; value: string; color: string }> = [
    { label: 'WINS', value: String(view.wins), color: WHITE },
    { label: 'LOSSES', value: String(view.losses), color: WHITE },
    {
      label: 'NET',
      value: formatNet(view.net),
      color: view.net >= 0 ? GOLD_BRIGHT : WHITE_DIM,
    },
    { label: 'RANK', value: view.rank, color: GOLD_BRIGHT },
  ];

  stats.forEach((stat, index) => {
    const x = leftX + index * (statWidth + statGap);
    drawRoundedRect(ctx, x, statsY, statWidth, statsHeight, 10);
    ctx.fillStyle = 'rgba(248, 244, 232, 0.04)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(200, 162, 74, 0.55)';
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.fillRect(x + 2, statsY + 2, statWidth - 4, 6);

    ctx.fillStyle = GOLD_DIM;
    ctx.font = `700 20px ${SANS}`;
    drawTrackedText(
      ctx,
      stat.label,
      x + statWidth / 2,
      statsY + 52,
      4,
      'center'
    );
    ctx.fillStyle = stat.color;
    ctx.font = `700 54px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(stat.value, x + statWidth / 2, statsY + 122);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 20px ${SANS}`;
  drawTrackedText(ctx, 'COMPETITION PERIOD', leftX, 1952, 3.8, 'left');
  ctx.fillStyle = WHITE;
  ctx.font = `600 36px ${SERIF}`;
  ctx.fillText(view.dateLabel, leftX, 2002);

  ctx.fillStyle = GOLD_DIM;
  ctx.font = `700 20px ${SANS}`;
  drawTrackedText(ctx, 'CASE FILE', leftX, 2070, 3.8, 'left');
  ctx.fillStyle = WHITE_DIM;
  drawFittedLine(
    ctx,
    view.caseTitle,
    leftX,
    2114,
    leftWidth,
    34,
    24,
    SERIF,
    '600'
  );

  const artX = 2100;
  const artY = 512;
  const artWidth = 1208;
  const artHeight = 1420;
  drawRoundedRect(ctx, artX, artY, artWidth, artHeight, 18);
  ctx.fillStyle = BLACK_SOFT;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
  drawRoundedRect(ctx, artX + 18, artY + 18, artWidth - 36, artHeight - 36, 12);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(240, 212, 136, 0.35)';
  ctx.stroke();

  if (image !== null) {
    drawImageContained(
      ctx,
      image,
      artX + 34,
      artY + 34,
      artWidth - 68,
      artHeight - 68
    );
  } else {
    drawCrown(ctx, artX + artWidth / 2, artY + 360, 190, GOLD_BRIGHT);
    drawTrophy(ctx, artX + artWidth / 2, artY + 770, 300, GOLD_BRIGHT);
    drawGavel(ctx, artX + artWidth / 2, artY + 1120, 280, GOLD);
    ctx.fillStyle = GOLD_DIM;
    ctx.font = `700 22px ${SANS}`;
    drawTrackedText(
      ctx,
      'CHAMPION EXHIBIT',
      artX + artWidth / 2,
      artY + 1290,
      4.2,
      'center'
    );
  }

  const sealX = artX + artWidth / 2;
  const sealY = 2104;
  const sealRadius = 128;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sealX, sealY, sealRadius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(200, 162, 74, 0.08)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = GOLD;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sealX, sealY, sealRadius - 16, 0, Math.PI * 2);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(240, 212, 136, 0.6)';
  ctx.stroke();
  drawCrown(ctx, sealX, sealY - 48, 62, GOLD_BRIGHT);
  ctx.fillStyle = WHITE;
  ctx.font = `700 29px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('MEMEJURY', sealX, sealY + 36);
  ctx.fillStyle = WHITE_DIM;
  ctx.font = `800 13px ${SANS}`;
  drawTrackedText(
    ctx,
    view.isChampion ? 'CHAMPION' : 'FINALIST',
    sealX,
    sealY + 66,
    2.4,
    'center'
  );
  ctx.restore();

  ctx.fillStyle = GOLD;
  ctx.font = `700 17px ${SANS}`;
  drawTrackedText(ctx, sealText, sealX, sealY + 160, 2.6, 'center');

  ctx.strokeStyle = 'rgba(200, 162, 74, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(198, 2302);
  ctx.lineTo(width - 198, 2302);
  ctx.stroke();

  ctx.fillStyle = WHITE_DIM;
  ctx.font = `700 22px ${SANS}`;
  drawTrackedText(
    ctx,
    'MEMEJURY \u00b7 EVERY MEME DESERVES A VERDICT \u00b7 DAILY DOCKET',
    width / 2,
    2362,
    4,
    'center'
  );
}
function readPngDataUrl(canvas: HTMLCanvasElement): string | null {
  try {
    return canvas.toDataURL(CERTIFICATE_MIME);
  } catch {
    return null;
  }
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
  if (match === null) {
    return null;
  }
  const mime = match[1];
  const payload = match[2];
  if (mime === undefined || payload === undefined) {
    return null;
  }
  try {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function loadImage(source: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      resolve(image);
    };
    image.onerror = () => {
      resolve(null);
    };
    image.src = source;
  });
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

function isShareAbort(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}

function canShareFile(shareData: ShareData, file: File): boolean {
  try {
    return (
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ ...shareData, files: [file] })
    );
  } catch {
    return false;
  }
}

function ChampionEmblem() {
  return (
    <div className="mc-cert__emblem" aria-hidden="true">
      <svg viewBox="0 0 220 300" focusable="false">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            d="M62 44 76 24l20 14 14-28 14 28 20-14 14 20-10 36H72z"
            fill="currentColor"
            stroke="none"
          />
          <path d="M72 78h76" />
          <path
            d="M92 126h36v18c0 18-18 30-18 30s-18-12-18-30z"
            fill="currentColor"
            stroke="none"
          />
          <path d="M92 132c-18 0-26-12-26-26M128 132c18 0 26-12 26-26" />
          <path
            d="M104 176h12v20h14v14H90v-14h14z"
            fill="currentColor"
            stroke="none"
          />
          <g transform="rotate(-28 110 246)">
            <rect
              x="72"
              y="224"
              width="76"
              height="44"
              rx="8"
              fill="currentColor"
              stroke="none"
            />
            <rect
              x="140"
              y="240"
              width="66"
              height="12"
              rx="6"
              fill="currentColor"
              stroke="none"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}

export const CertificateModal = ({
  open,
  data,
  onClose,
}: CertificateModalProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const dialogTitleId = `${id}-certificate-title`;
  const descriptionId = `${id}-certificate-description`;
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState('');
  const [hostedUrl, setHostedUrl] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    const previousActive =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const timer = window.setTimeout(() => {
      const autofocus = dialog.querySelector<HTMLElement>('[data-autofocus]');
      (autofocus ?? dialog).focus();
    }, 0);

    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      if (previousActive !== null) {
        previousActive.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || data === null) {
      return;
    }
    const canvas = canvasRef.current;
    if (canvas === null) {
      return;
    }
    if (canvas.width !== EXPORT_WIDTH) {
      canvas.width = EXPORT_WIDTH;
    }
    if (canvas.height !== EXPORT_HEIGHT) {
      canvas.height = EXPORT_HEIGHT;
    }
    const ctx = canvas.getContext('2d');
    if (ctx === null) {
      return;
    }
    imageRef.current = null;
    drawCertificate(ctx, data, null);

    const source = exhibitUrl(data.imageUrl);
    if (source === undefined) {
      return;
    }
    let cancelled = false;
    void loadImage(source).then((image) => {
      if (cancelled || image === null) {
        return;
      }
      imageRef.current = image;
      drawCertificate(ctx, data, image);
    });
    return () => {
      cancelled = true;
    };
  }, [open, data]);

  const handleClose = (): void => {
    setStatus('');
    setHostedUrl(undefined);
    setBusy(false);
    onClose();
  };

  const handleDialogKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>
  ): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      handleClose();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => !element.hasAttribute('aria-hidden'));
    if (focusable.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (first === undefined || last === undefined) {
      return;
    }
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleBackdropMouseDown = (
    event: ReactMouseEvent<HTMLDivElement>
  ): void => {
    if (event.target === event.currentTarget) {
      handleClose();
    }
  };

  const renderPng = (): { dataUrl: string; blob: Blob | null } | null => {
    if (data === null) {
      return null;
    }
    const canvas = canvasRef.current;
    if (canvas === null) {
      return null;
    }
    const draw = (image: HTMLImageElement | null): boolean => {
      canvas.width = EXPORT_WIDTH;
      canvas.height = EXPORT_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (ctx === null) {
        return false;
      }
      drawCertificate(ctx, data, image);
      return true;
    };
    if (!draw(imageRef.current)) {
      return null;
    }
    let dataUrl = readPngDataUrl(canvas);
    if (dataUrl === null) {
      imageRef.current = null;
      if (!draw(null)) {
        return null;
      }
      dataUrl = readPngDataUrl(canvas);
    }
    if (dataUrl === null) {
      return null;
    }
    return { dataUrl, blob: dataUrlToBlob(dataUrl) };
  };
  const handleDownload = async (): Promise<void> => {
    if (data === null) {
      setStatus('Certificate data is not ready yet.');
      return;
    }
    if (busy) {
      return;
    }
    setBusy(true);
    setStatus('Preparing the hosted certificate image\u2026');
    const png = renderPng();
    if (png === null) {
      setBusy(false);
      setStatus('The certificate image could not be prepared. Please try again.');
      return;
    }
    const filename = certificateFilename(data);
    try {
      const response = await uploadExhibitData(
        png.dataUrl,
        `MemeJury certificate for u/${cleanUsername(data.username)}`
      );
      if (response.status !== 'ok' || response.imageUrl.length === 0) {
        throw new Error('the image host did not return a URL');
      }
      setHostedUrl(response.imageUrl);
      setStatus(
        'Certificate image is ready. Open the hosted image, then save or long-press it to download.'
      );
      setBusy(false);
      return;
    } catch {
      if (png.blob !== null) {
        const file = new File([png.blob], filename, { type: CERTIFICATE_MIME });
        const shareData: ShareData = {
          title: `MemeJury certificate \u00b7 ${data.title}`,
          text: certificateShareText(data),
        };
        if (canShareFile(shareData, file)) {
          try {
            await navigator.share({ ...shareData, files: [file] });
            setStatus('Certificate shared.');
            setBusy(false);
            return;
          } catch (error) {
            if (isShareAbort(error)) {
              setStatus('Share canceled.');
              setBusy(false);
              return;
            }
          }
        }
        triggerDownload(png.blob, filename);
        setStatus(
          'The hosted image is unavailable, so the PNG downloaded directly. Save it from your downloads.'
        );
        setBusy(false);
        return;
      }
      setStatus(
        'The hosted image is unavailable and the PNG could not be prepared. Please try again.'
      );
      setBusy(false);
    }
  };

  const handleShare = async (): Promise<void> => {
    if (data === null) {
      setStatus('Certificate data is not ready yet.');
      return;
    }
    if (busy) {
      return;
    }
    setBusy(true);
    const png = renderPng();
    if (png === null || png.blob === null) {
      setBusy(false);
      setStatus('The certificate image could not be prepared. Please try again.');
      return;
    }
    const filename = certificateFilename(data);
    const file = new File([png.blob], filename, { type: CERTIFICATE_MIME });
    const shareData: ShareData = {
      title: `MemeJury certificate \u00b7 ${data.title}`,
      text: certificateShareText(data),
    };
    if (canShareFile(shareData, file)) {
      try {
        await navigator.share({ ...shareData, files: [file] });
        setStatus('Certificate shared.');
        setBusy(false);
        return;
      } catch (error) {
        if (isShareAbort(error)) {
          setStatus('Share canceled.');
          setBusy(false);
          return;
        }
      }
    }
    triggerDownload(png.blob, filename);
    setStatus(
      'Sharing apps are not available here. The PNG downloaded instead.'
    );
    setBusy(false);
  };

  if (!open) {
    return null;
  }

  const view = data === null ? null : buildView(data);
  const filename =
    data === null ? 'memejury-certificate.png' : certificateFilename(data);

  const description =
    view === null
      ? 'Certificate data is not available yet. Close this dialog and try again.'
      : `An A4 landscape MEMEJURY certificate for u/${view.username}: ${view.rank} in ${view.caseTitle}.`;

  return (
    <div className="mc-cert" onMouseDown={handleBackdropMouseDown}>
      <div
        className="mc-cert__panel"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={dialogTitleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
      >
        <header className="mc-cert__panel-head">
          <div className="mc-cert__panel-heading">
            <p className="mc-kicker mc-cert__kicker">Daily docket</p>
            <h2 className="mc-cert__heading" id={dialogTitleId}>
              Your MEMEJURY certificate
            </h2>
          </div>
          <button
            type="button"
            className="mc-cert__close-x"
            aria-label="Close certificate"
            data-autofocus
            onClick={handleClose}
          >
            <span aria-hidden="true">{'\u00d7'}</span>
          </button>
        </header>

        {view === null ? (
          <div className="mc-cert__missing" role="status">
            <p className="mc-cert__missing-text" id={descriptionId}>
              {description}
            </p>
            <button
              type="button"
              className="mc-btn mc-btn--secondary"
              onClick={handleClose}
            >
              Close
            </button>
          </div>
        ) : (
          <>
            <p className="mc-cert__intro" id={descriptionId}>
              {description}
            </p>

            <div className="mc-cert__layout">
              <div className="mc-cert__preview">
                <article
                  className={`mc-cert__paper${
                    view.isChampion
                      ? ' mc-cert__paper--champion'
                      : ' mc-cert__paper--finalist'
                  }`}
                  aria-label={`MEMEJURY certificate for u/${view.username}: ${view.rank}`}
                >
                  <header className="mc-cert__paper-head">
                    <div className="mc-cert__paper-brand">
                      <p className="mc-cert__brand">MEMEJURY</p>
                      <p className="mc-cert__tagline">
                        Every meme deserves a verdict.
                      </p>
                    </div>
                    <p className="mc-cert__doc">
                      Daily Docket
                      <span>Certificate of Verdict</span>
                    </p>
                  </header>

                  <div className="mc-cert__paper-body">
                    <div className="mc-cert__copy">
                      <p className="mc-cert__champion-line">
                        {view.isChampion
                          ? 'OFFICIAL MEMEJURY CHAMPION'
                          : 'OFFICIAL MEMEJURY FINALIST'}
                      </p>
                      <p className="mc-cert__rank-line">
                        Rank <strong>{view.rank}</strong>
                      </p>
                      <p className="mc-cert__label">Awarded to</p>
                      <p className="mc-cert__username">u/{view.username}</p>
                      <p className="mc-cert__label">Winning meme</p>
                      <blockquote className="mc-cert__caption">
                        {view.caption}
                      </blockquote>
                      <div className="mc-cert__earned">
                        <p className="mc-cert__earned-label">Earned title</p>
                        <div className="mc-cert__earned-main">
                          <span
                            className="mc-cert__earned-seal"
                            aria-hidden="true"
                          >
                            <TitleBadge
                              title={view.title}
                              size={52}
                              className="mc-cert__earned-badge"
                            />
                          </span>
                          <div className="mc-cert__earned-copy">
                            <p className="mc-cert__earned-name">{view.title}</p>
                            {view.levelTitle.length > 0 ? (
                              <p className="mc-cert__earned-level">
                                {view.levelTitle}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <dl className="mc-cert__stats">
                        <div className="mc-cert__stat">
                          <dt>Wins</dt>
                          <dd>{view.wins}</dd>
                        </div>
                        <div className="mc-cert__stat">
                          <dt>Losses</dt>
                          <dd>{view.losses}</dd>
                        </div>
                        <div className="mc-cert__stat">
                          <dt>Net</dt>
                          <dd>{formatNet(view.net)}</dd>
                        </div>
                        <div className="mc-cert__stat">
                          <dt>Rank</dt>
                          <dd>{view.rank}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="mc-cert__art">
                      {view.imageUrl !== undefined ? (
                        <img
                          className="mc-cert__meme-image"
                          src={view.imageUrl}
                          alt={view.imageAlt}
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <ChampionEmblem />
                      )}
                      <div className="mc-cert__seal">
                        <span className="mc-cert__seal-brand">MEMEJURY</span>
                        <small>
                          {view.isChampion
                            ? 'OFFICIAL MEMEJURY CHAMPION'
                            : 'OFFICIAL MEMEJURY FINALIST'}
                        </small>
                      </div>
                    </div>
                  </div>

                  <footer className="mc-cert__paper-foot">
                    <span>
                      Competition period &middot; {view.dateLabel}
                    </span>
                    <span>{view.caseTitle}</span>
                  </footer>
                </article>
              </div>

              <div className="mc-cert__controls">
                <div className="mc-cert__actions">
                  <button
                    type="button"
                    className="mc-btn mc-btn--gold"
                    disabled={busy}
                    onClick={() => {
                      void handleDownload();
                    }}
                  >
                    {busy ? 'Preparing hosted image\u2026' : 'Download PNG'}
                  </button>
                  <button
                    type="button"
                    className="mc-btn mc-btn--secondary"
                    disabled={busy}
                    onClick={() => {
                      void handleShare();
                    }}
                  >
                    Share to other apps
                  </button>
                  <button
                    type="button"
                    className="mc-btn mc-btn--secondary"
                    onClick={handleClose}
                  >
                    Close
                  </button>
                </div>

                {hostedUrl !== undefined ? (
                  <div
                    className="mc-cert__hosted"
                    data-testid="certificate-hosted"
                  >
                    <a
                      className="mc-btn mc-btn--secondary mc-cert__hosted-link"
                      data-testid="certificate-open-link"
                      href={hostedUrl}
                      download={filename}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open hosted certificate image
                    </a>
                    <p className="mc-cert__hosted-hint">
                      The PNG is hosted by the court. Open it, then use Save
                      image or long-press the image to keep it.
                    </p>
                  </div>
                ) : null}

                <p className="mc-cert__note">
                  Downloads are uploaded through the court&apos;s image host,
                  so the certificate opens as a Reddit-hosted PNG that you can
                  save or long-press.
                </p>
                <p className="mc-cert__status" role="status" aria-live="polite">
                  {status}
                </p>
              </div>
            </div>

            <canvas
              ref={canvasRef}
              className="mc-cert__canvas"
              width={EXPORT_WIDTH}
              height={EXPORT_HEIGHT}
              aria-hidden="true"
            />
          </>
        )}
      </div>
    </div>
  );
};