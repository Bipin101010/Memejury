import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCaseForSession } from '../src/shared/cases.ts';
import { getClerkExhibitsForCase } from '../src/shared/clerk.ts';
import {
  CAPTION_MIN_LENGTH,
  CONTENT_POST_LIMIT_MESSAGE,
  CONTENT_POST_RATE_CODE,
  CONTENT_POSTS_PER_UTC_DAY,
} from '../src/shared/constants.ts';
import { getExhibitById } from '../src/shared/exhibits.ts';
import {
  currentSession,
  getTimeline,
  isoWeekKey,
  previousDateKey,
  previousSessionId,
} from '../src/shared/phases.ts';
import {
  feedHotScore,
  levelForXp,
  sanitizeCaptionText,
  toggleReaction,
} from '../src/shared/scoring.ts';
import type {
  CertificatesResponse,
  ProfileHistoryEntry,
  ProfileResponse,
} from '../src/shared/api.ts';
import type {
  CaptionEntry,
  CaseDefinition,
  CaseView,
  GalleryResponse,
  InitResponse,
  LeaderboardResponse,
  MemeReply,
  PlayerView,
  Phase,
  PublicCaption,
  Reaction,
  VerdictView,
} from '../src/shared/types.ts';

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT ?? 4173);
const INITIAL_NOW = Date.now();
const INITIAL_SESSION = currentSession(INITIAL_NOW);
let SERVER_NOW = INITIAL_NOW;
let SESSION = INITIAL_SESSION.session;
let DATE_KEY = INITIAL_SESSION.dateKey;
let PREVIOUS_DATE_KEY = previousDateKey(DATE_KEY);
let SESSION_ID = INITIAL_SESSION.sessionId;
let SESSION_TIMELINE = INITIAL_SESSION.timeline;

let PREVIOUS_SESSION_ID = previousSessionId(SESSION_ID);
let CASE_DEF = getCaseForSession(SESSION_ID);
let PREVIOUS_CASE_DEF = getCaseForSession(PREVIOUS_SESSION_ID);
let TIMELINE = getTimeline(DATE_KEY, SERVER_NOW);

const PREVIEW_USER = {
  userId: 't2_localpreview',
  username: 'LocalPreview',
};
const PREVIEW_SUBREDDIT = 'memecourt';
const PREVIEW_POST_ID = 't3_localpreview';
const REPLY_MAX_LENGTH = 180;

function buildClerkEntries(
  dateKey: string,
  caseDef: CaseDefinition
): CaptionEntry[] {
  const timeline = getTimeline(dateKey, SERVER_NOW);
  return getClerkExhibitsForCase(caseDef, 4).map((exhibit, index) => {
    const entry: CaptionEntry = {
      id: `clerk:${caseDef.id}:${exhibit.id}`,
      caseId: caseDef.id,
      dateKey,
      authorId: 'clerk',
      authorName: 'The Court Clerk',
      isClerk: true,
      text: exhibit.text,
      createdAt: timeline.opensAt + index,
      votes: 0,
    };
    const exhibitId = exhibit.imageAssetId ?? caseDef.exhibit;
    const catalog = exhibitId === undefined ? undefined : getExhibitById(exhibitId);
    if (catalog !== undefined) {
      entry.imageUrl = catalog.file;
      entry.imageAssetId = catalog.id;
      entry.imageAlt = exhibit.imageAlt ?? catalog.alt;
    }
    return entry;
  });
}

function toPublicCaption(
  entry: CaptionEntry,
  viewerId: string,
  votes?: number,
  rank?: number,
  viewerReaction?: Reaction
): PublicCaption {
  const caption: PublicCaption = {
    id: entry.id,
    text: entry.text,
    isClerk: entry.isClerk,
    isOwn: entry.authorId === viewerId,
  };
  if (entry.imageUrl !== undefined) {
    caption.imageUrl = entry.imageUrl;
  }
  if (entry.imageAssetId !== undefined) {
    caption.imageAssetId = entry.imageAssetId;
  }
  if (entry.imageAlt !== undefined) {
    caption.imageAlt = entry.imageAlt;
  }
  if (votes !== undefined) {
    caption.votes = votes;
  }
  if (rank !== undefined) {
    caption.rank = rank;
  }
  if (viewerReaction !== undefined) {
    caption.viewerReaction = viewerReaction;
  }
  const replies = previewReplies[entry.id];
  if (replies !== undefined && replies.length > 0) {
    caption.replyCount = replies.length;
  }
  return caption;
}

function zeroTally(entries: CaptionEntry[]): Record<string, number> {
  const tally: Record<string, number> = {};
  for (const entry of entries) {
    tally[entry.id] = 0;
  }
  return tally;
}

let CURRENT_CLERK_ENTRIES = buildClerkEntries(DATE_KEY, CASE_DEF);
const CURRENT_ALL_ENTRIES: CaptionEntry[] = [...CURRENT_CLERK_ENTRIES];

let previewSubmission: CaptionEntry | null = null;
let previewReplies: Record<string, MemeReply[]> = {};
let previewReplyAuthors = new Set<string>();
let previewReplyCounter = 0;
let previewContentPosts = 0;
let previewHasVoted = false;
let previewTally: Record<string, number> = zeroTally(CURRENT_ALL_ENTRIES);
let previewLosses: Record<string, number> = zeroTally(CURRENT_ALL_ENTRIES);
let previewReactions: Record<string, Reaction> = {};
let previewTotalVotes = 0;

function resetPreviewState(): void {
  previewSubmission = null;
  previewReplies = {};
  previewReplyAuthors.clear();
  previewReplyCounter = 0;
  previewContentPosts = 0;
  previewHasVoted = false;
  previewReactions = {};
  previewTotalVotes = 0;
  CURRENT_ALL_ENTRIES.length = 0;
  CURRENT_ALL_ENTRIES.push(...CURRENT_CLERK_ENTRIES);
  previewTally = zeroTally(CURRENT_ALL_ENTRIES);
  previewLosses = zeroTally(CURRENT_ALL_ENTRIES);
}

function tryConsumeContentPost(): boolean {
  if (previewContentPosts >= CONTENT_POSTS_PER_UTC_DAY) {
    return false;
  }
  previewContentPosts += 1;
  return true;
}

function previewTotalReactions(): number {
  const wins = Object.values(previewTally).reduce(
    (sum, value) => sum + Math.max(0, value),
    0
  );
  const losses = Object.values(previewLosses).reduce(
    (sum, value) => sum + Math.max(0, value),
    0
  );
  return wins + losses;
}

const PREVIEW_OTHER_SEEDS = [
  {
    id: 'preview-other-hot',
    authorId: 't2_preview_hot',
    authorName: 'Preview Plaintiff',
    text: 'Hot docket: the evidence is still warm.',
    wins: 6,
    losses: 0,
  },
  {
    id: 'preview-other-cold',
    authorId: 't2_preview_cold',
    authorName: 'Preview Defendant',
    text: 'Cold docket: the evidence has gone stale.',
    wins: 4,
    losses: 2,
  },
];

function seedPreviewOthers(): string[] {
  const ids: string[] = [];
  for (const seed of PREVIEW_OTHER_SEEDS) {
    if (!CURRENT_ALL_ENTRIES.some((entry) => entry.id === seed.id)) {
      const entry: CaptionEntry = {
        id: seed.id,
        caseId: CASE_DEF.id,
        dateKey: DATE_KEY,
        authorId: seed.authorId,
        authorName: seed.authorName,
        isClerk: false,
        text: seed.text,
        createdAt: SERVER_NOW - 60 * 60 * 1000,
        votes: seed.wins,
      };
      CURRENT_ALL_ENTRIES.push(entry);
    }
    previewTally[seed.id] = seed.wins;
    previewLosses[seed.id] = seed.losses;
    ids.push(seed.id);
  }
  return ids;
}

function compareCaptionIds(a: CaptionEntry, b: CaptionEntry): number {
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
}

function feedGroup(entry: CaptionEntry, viewerId: string): number {
  if (entry.isClerk === true) {
    return 2;
  }
  if (viewerId.length > 0 && entry.authorId === viewerId) {
    return 0;
  }
  return 1;
}

function compareFeedEntries(
  a: CaptionEntry,
  b: CaptionEntry,
  viewerId: string,
  wins: Record<string, number>,
  losses: Record<string, number>,
  now: number
): number {
  const aGroup = feedGroup(a, viewerId);
  const bGroup = feedGroup(b, viewerId);
  if (aGroup !== bGroup) {
    return aGroup - bGroup;
  }

  if (aGroup === 0) {
    if (a.createdAt !== b.createdAt) {
      return b.createdAt - a.createdAt;
    }
    return compareCaptionIds(a, b);
  }

  const aWins = wins[a.id] ?? a.wins ?? a.votes ?? 0;
  const bWins = wins[b.id] ?? b.wins ?? b.votes ?? 0;
  const aLosses = losses[a.id] ?? a.losses ?? 0;
  const bLosses = losses[b.id] ?? b.losses ?? 0;

  if (aGroup === 1) {
    const aHot = feedHotScore({
      wins: aWins,
      losses: aLosses,
      createdAt: a.createdAt,
      now,
    });
    const bHot = feedHotScore({
      wins: bWins,
      losses: bLosses,
      createdAt: b.createdAt,
      now,
    });
    if (aHot !== bHot) {
      return bHot - aHot;
    }
  }

  const aNet = aWins - 0.5 * aLosses;
  const bNet = bWins - 0.5 * bLosses;
  if (aNet !== bNet) {
    return bNet - aNet;
  }
  if (aWins !== bWins) {
    return bWins - aWins;
  }
  if (a.createdAt !== b.createdAt) {
    return a.createdAt - b.createdAt;
  }
  return compareCaptionIds(a, b);
}

function currentEntries(): CaptionEntry[] {
  const entries: CaptionEntry[] = [...CURRENT_ALL_ENTRIES];
  if (previewSubmission !== null) {
    entries.push(previewSubmission);
  }
  return [...entries].sort((a, b) =>
    compareFeedEntries(
      a,
      b,
      PREVIEW_USER.userId,
      previewTally,
      previewLosses,
      SERVER_NOW
    )
  );
}

let PREVIOUS_VERDICT: VerdictView = {
  caseId: PREVIOUS_CASE_DEF.id,
  dateKey: PREVIOUS_DATE_KEY,
  sessionId: PREVIOUS_SESSION_ID,
  status: 'empty',
  top: [],
  totalVotes: 0,
  submissionCount: 0,
  judgeQuip: '',
  computedAt: SERVER_NOW,
  message:
    'No player memes were posted in the local preview, so there is no verdict.',
};

function syncPreviewSession(now: number): void {
  SERVER_NOW = now;
  const current = currentSession(now);
  if (current.sessionId === SESSION_ID) {
    return;
  }
  SESSION = current.session;
  DATE_KEY = current.dateKey;
  PREVIOUS_DATE_KEY = previousDateKey(DATE_KEY);
  SESSION_ID = current.sessionId;
  SESSION_TIMELINE = current.timeline;
  PREVIOUS_SESSION_ID = previousSessionId(SESSION_ID);
  CASE_DEF = getCaseForSession(SESSION_ID);
  PREVIOUS_CASE_DEF = getCaseForSession(PREVIOUS_SESSION_ID);
  TIMELINE = getTimeline(DATE_KEY, now);
  PREVIOUS_VERDICT = {
    caseId: PREVIOUS_CASE_DEF.id,
    dateKey: PREVIOUS_DATE_KEY,
    sessionId: PREVIOUS_SESSION_ID,
    status: 'empty',
    top: [],
    totalVotes: 0,
    submissionCount: 0,
    judgeQuip: '',
    computedAt: now,
    message:
      'No player memes were posted in the local preview, so there is no verdict.',
  };
  CURRENT_CLERK_ENTRIES = buildClerkEntries(DATE_KEY, CASE_DEF);
  resetPreviewState();
}

const PREVIEW_LEVEL = levelForXp(0);
const PREVIEW_PLAYER: PlayerView = {
  userId: PREVIEW_USER.userId,
  username: PREVIEW_USER.username,
  xp: 0,
  aura: 0,
  level: PREVIEW_LEVEL.level,
  levelTitle: PREVIEW_LEVEL.title,
  levelProgress: PREVIEW_LEVEL.progress,
  xpIntoLevel: PREVIEW_LEVEL.xpIntoLevel,
  xpForNext: PREVIEW_LEVEL.xpForNext,
  wins: 0,
  submissions: 0,
  votesReceived: 0,
  daysPlayed: 0,
  streak: 0,
  achievements: [],
  todayRank: null,
};

const INIT_RESPONSE: InitResponse = {
  type: 'init',
  userId: PREVIEW_USER.userId,
  username: PREVIEW_USER.username,
  subredditName: PREVIEW_SUBREDDIT,
  postId: PREVIEW_POST_ID,
  isModerator: true,
  serverNow: SERVER_NOW,
};

function buildCaseView(): CaseView {
  const entries = currentEntries();
  const phase = SESSION_TIMELINE.phase;
  const casePhase: Phase = phase === 'open' ? 'voting' : 'final';
  const timeline = {
    ...TIMELINE,
    phase: casePhase,
    submissionsCloseAt: SESSION_TIMELINE.closesAt,
    verdictAt: SESSION_TIMELINE.resultAt,
    closesAt: SESSION_TIMELINE.closesAt,
    middayAt: SESSION_TIMELINE.resultAt,
  };
  return {
    case: CASE_DEF,
    timeline,
    phase: casePhase,
    session: SESSION,
    sessionId: SESSION_ID,
    sessionPhase: phase,
    canPost: SESSION_TIMELINE.canPost,
    canVote: SESSION_TIMELINE.canVote,
    closesAt: SESSION_TIMELINE.closesAt,
    resultAt: SESSION_TIMELINE.resultAt,
    serverNow: SERVER_NOW,
    postId: PREVIEW_POST_ID,
    submission: previewSubmission,
    submissionCount: previewSubmission === null ? 0 : 1,
    captionCount: entries.length,
    totalVotes: previewTotalVotes,
    hasVoted: previewHasVoted,
    verdict: null,
    tallies: { ...previewTally },
    losses: { ...previewLosses },
    ballot: entries.map((entry) =>
      toPublicCaption(
        entry,
        PREVIEW_USER.userId,
        previewTally[entry.id] ?? 0,
        undefined,
        previewReactions[entry.id]
      )
    ),
    previous: {
      dateKey: PREVIOUS_DATE_KEY,
      case: PREVIOUS_CASE_DEF,
      verdict: PREVIOUS_VERDICT,
    },
    player: PREVIEW_PLAYER,
    streak: PREVIEW_PLAYER.streak,
  };
}

function buildGallery(): GalleryResponse {
  const entries = currentEntries();
  return {
    phase: SESSION_TIMELINE.phase === 'open' ? 'voting' : 'final',
    captions: entries.map((entry) =>
      toPublicCaption(
        entry,
        PREVIEW_USER.userId,
        previewTally[entry.id] ?? 0,
        undefined,
        previewReactions[entry.id]
      )
    ),
    totalVotes: previewTotalVotes,
    hasVoted: previewHasVoted,
    verdict: null,
    tallies: { ...previewTally },
    losses: { ...previewLosses },
  };
}

function buildLeaderboard(board: 'daily' | 'weekly' | 'all'): LeaderboardResponse {
  let label: string;
  if (board === 'daily') {
    label = `Daily ${PREVIOUS_DATE_KEY} (local preview)`;
  } else if (board === 'weekly') {
    label = `Weekly ${isoWeekKey(DATE_KEY)} (local preview)`;
  } else {
    label = 'All-time (local preview)';
  }
  return {
    board,
    label,
    rows: [],
    you: null,
    updatedAt: SERVER_NOW,
    pending: false,
    totalPlayers: 0,
  };
}

const PROFILE_HISTORY: ProfileHistoryEntry[] = [];

const PROFILE_RESPONSE: ProfileResponse = {
  player: PREVIEW_PLAYER,
  history: PROFILE_HISTORY,
};

const CERTIFICATES_RESPONSE: CertificatesResponse = {
  status: 'ok',
  certificates: [],
};

const TOOLS_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(TOOLS_DIR, '..');
const CLIENT_DIR = join(ROOT_DIR, 'dist', 'client');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function sendJson(
  res: ServerResponse,
  status: number,
  payload: unknown
): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(
  res: ServerResponse,
  status: number,
  body: string
): void {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
    });
    req.on('end', () => {
      resolveBody(body);
    });
    req.on('error', () => {
      resolveBody(body);
    });
  });
}

type PreviewImageFields = {
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
};

function parseJsonBody(raw: string): unknown {
  if (raw.trim().length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readStringField(
  record: Record<string, unknown>,
  key: string
): string | undefined {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function exhibitIdFromUrl(url: string): string | undefined {
  if (!url.startsWith('/exhibits/')) {
    return undefined;
  }
  const withoutPrefix = url.slice('/exhibits/'.length);
  const withoutExtension = withoutPrefix.replace(
    /\.(?:svg|png|jpe?g|webp|gif)$/i,
    ''
  );
  return withoutExtension.split('/')[0] ?? withoutExtension;
}

function resolvePreviewImage(
  record: Record<string, unknown>
): PreviewImageFields {
  const altText = readStringField(record, 'imageAlt');
  const imageAlt =
    altText !== undefined && altText.trim().length > 0
      ? altText.trim()
      : undefined;

  const imageValue = record.image;
  if (!isRecord(imageValue)) {
    return imageAlt === undefined ? {} : { imageAlt };
  }

  const kind = readStringField(imageValue, 'kind');
  if (kind === 'library') {
    const assetId = readStringField(imageValue, 'assetId');
    if (assetId !== undefined) {
      const catalog = getExhibitById(assetId);
      if (catalog !== undefined) {
        return {
          imageAssetId: catalog.id,
          imageUrl: catalog.file,
          imageAlt: imageAlt ?? catalog.alt,
        };
      }
    }
  }

  const url = readStringField(imageValue, 'url');
  if (url !== undefined && url.length > 0) {
    const exhibitId = exhibitIdFromUrl(url);
    if (exhibitId !== undefined) {
      const catalog = getExhibitById(exhibitId);
      if (catalog !== undefined) {
        return {
          imageAssetId: catalog.id,
          imageUrl: catalog.file,
          imageAlt: imageAlt ?? catalog.alt,
        };
      }
    }
    return imageAlt === undefined
      ? { imageUrl: url }
      : { imageUrl: url, imageAlt };
  }

  return imageAlt === undefined ? {} : { imageAlt };
}

function resolveStaticPath(pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const relative =
    decoded === '/' ? 'game.html' : decoded.replace(/^\/+/, '');
  const candidate = resolve(CLIENT_DIR, relative);
  const clientPrefix = CLIENT_DIR.endsWith(sep)
    ? CLIENT_DIR
    : `${CLIENT_DIR}${sep}`;
  if (candidate !== CLIENT_DIR && !candidate.startsWith(clientPrefix)) {
    return null;
  }
  return candidate;
}

async function serveStatic(
  pathname: string,
  res: ServerResponse
): Promise<void> {
  const filePath = resolveStaticPath(pathname);
  if (filePath === null) {
    sendText(res, 403, 'Forbidden');
    return;
  }
  let data: Buffer;
  try {
    data = await readFile(filePath);
  } catch {
    sendText(res, 404, 'Not found');
    return;
  }
  const mime = MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': data.length,
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

function buildPreviewShareText(kind: string): string {
  const submissionText = previewSubmission?.text;
  if (kind === 'meme') {
    return [
      '\u2696\ufe0f MEMEJURY \u2014 MY MEME',
      submissionText === undefined
        ? 'No meme on the local preview record yet.'
        : `Meme: "${submissionText}"`,
      `Case: ${CASE_DEF.title}`,
      'Every meme deserves a verdict.',
    ].join('\n');
  }
  if (kind === 'certificate') {
    return [
      '\u2696\ufe0f MEMEJURY \u2014 CERTIFICATE',
      'No certificates on the local preview record yet.',
      'Every meme deserves a verdict.',
    ].join('\n');
  }
  if (kind === 'badge') {
    return [
      '\u2696\ufe0f MEMEJURY \u2014 TITLE',
      'No titles or achievements on the local preview record yet.',
      'Every meme deserves a verdict.',
    ].join('\n');
  }
  if (kind === 'verdict') {
    return [
      '\u2696\ufe0f MEMEJURY \u2014 VERDICT',
      'No verdict on the local preview record yet.',
      'Every meme deserves a verdict.',
    ].join('\n');
  }
  return [
    `\u2696\ufe0f MEMEJURY \u2014 ${CASE_DEF.title}`,
    submissionText === undefined
      ? 'No verdict on the local preview record yet.'
      : `My meme: "${submissionText}"`,
    'Every meme deserves a verdict.',
  ].join('\n');
}
async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL
): Promise<void> {
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, { status: 'ok', now: Date.now() });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/init') {
    sendJson(res, 200, { ...INIT_RESPONSE, serverNow: Date.now() });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/case') {
    sendJson(res, 200, buildCaseView());
    return;
  }

  if (req.method === 'GET' && pathname === '/api/gallery') {
    sendJson(res, 200, buildGallery());
    return;
  }

  if (req.method === 'GET' && pathname === '/api/verdict') {
    sendJson(res, 200, PREVIOUS_VERDICT);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/leaderboard') {
    const rawBoard = url.searchParams.get('board') ?? 'daily';
    if (rawBoard !== 'daily' && rawBoard !== 'weekly' && rawBoard !== 'all') {
      sendJson(res, 400, {
        message: 'Choose a valid leaderboard: daily, weekly, or all.',
        code: 'invalid_board',
      });
      return;
    }
    sendJson(res, 200, buildLeaderboard(rawBoard));
    return;
  }

  if (req.method === 'GET' && pathname === '/api/profile') {
    sendJson(res, 200, PROFILE_RESPONSE);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/certificates') {
    sendJson(res, 200, CERTIFICATES_RESPONSE);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/preview/content-posts') {
    sendJson(res, 200, {
      limit: CONTENT_POSTS_PER_UTC_DAY,
      used: previewContentPosts,
      remaining: Math.max(0, CONTENT_POSTS_PER_UTC_DAY - previewContentPosts),
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/replies') {
    const captionId = url.searchParams.get('captionId');
    if (captionId === null || captionId.length === 0) {
      sendJson(res, 400, {
        message: 'A meme id is required.',
        code: 'invalid_caption_id',
      });
      return;
    }
    const replies = [...(previewReplies[captionId] ?? [])].sort(
      (a, b) => a.createdAt - b.createdAt
    );
    sendJson(res, 200, { status: 'ok', replies: replies.slice(0, 50) });
    return;
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    sendJson(res, 404, {
      message: `No preview route for ${req.method ?? 'GET'} ${pathname}.`,
      code: 'preview_not_found',
    });
    return;
  }

  const rawBody = await readBody(req);

  if (pathname === '/api/preview/seed-others' && req.method === 'POST') {
    sendJson(res, 200, { status: 'ok', captionIds: seedPreviewOthers() });
    return;
  }

  if (pathname === '/api/preview/reset' && req.method === 'POST') {
    resetPreviewState();
    sendJson(res, 200, { status: 'ok' });
    return;
  }

  if (pathname === '/api/preview/content-posts' && req.method === 'POST') {
    const parsed = parseJsonBody(rawBody);
    const rawUsed = isRecord(parsed) ? parsed.used : undefined;
    if (typeof rawUsed !== 'number' || !Number.isFinite(rawUsed)) {
      sendJson(res, 400, {
        message: 'Set a numeric content-post count.',
        code: 'invalid_content_post_count',
      });
      return;
    }
    previewContentPosts = Math.max(
      0,
      Math.min(CONTENT_POSTS_PER_UTC_DAY, Math.floor(rawUsed))
    );
    sendJson(res, 200, {
      status: 'ok',
      limit: CONTENT_POSTS_PER_UTC_DAY,
      used: previewContentPosts,
      remaining: Math.max(0, CONTENT_POSTS_PER_UTC_DAY - previewContentPosts),
    });
    return;
  }

  if (pathname === '/api/caption' && req.method === 'POST') {
    const parsed = parseJsonBody(rawBody);
    if (!isRecord(parsed)) {
      sendJson(res, 400, {
        message: 'Caption text is required.',
        code: 'invalid_caption',
      });
      return;
    }

    const textValue = readStringField(parsed, 'text');
    const text = textValue === undefined ? '' : textValue.trim();
    if (text.length < CAPTION_MIN_LENGTH) {
      sendJson(res, 400, {
        message: 'Caption text is too short.',
        code: 'invalid_caption',
      });
      return;
    }

    const isNewCaption = previewSubmission === null;
    if (isNewCaption && !tryConsumeContentPost()) {
      sendJson(res, 429, {
        message: CONTENT_POST_LIMIT_MESSAGE,
        code: CONTENT_POST_RATE_CODE,
      });
      return;
    }

    const entry: CaptionEntry = {
      id: 'preview-submission',
      caseId: CASE_DEF.id,
      dateKey: DATE_KEY,
      authorId: PREVIEW_USER.userId,
      authorName: PREVIEW_USER.username,
      isClerk: false,
      text,
      createdAt: Date.now(),
      votes: 0,
    };
    const image = resolvePreviewImage(parsed);
    if (image.imageUrl !== undefined) {
      entry.imageUrl = image.imageUrl;
    }
    if (image.imageAssetId !== undefined) {
      entry.imageAssetId = image.imageAssetId;
    }
    if (image.imageAlt !== undefined) {
      entry.imageAlt = image.imageAlt;
    }

    previewSubmission = entry;
    if (previewTally[entry.id] === undefined) {
      previewTally[entry.id] = entry.votes;
    }

    sendJson(res, 200, {
      status: 'ok',
      entry,
      player: PREVIEW_PLAYER,
      nextPhaseAt: TIMELINE.submissionsCloseAt,
    });
    return;
  }

  if (pathname === '/api/caption' && req.method === 'DELETE') {
    previewSubmission = null;
    sendJson(res, 200, { status: 'ok' });
    return;
  }

  if (pathname === '/api/reply' && req.method === 'POST') {
    const parsed = parseJsonBody(rawBody);
    if (!isRecord(parsed)) {
      sendJson(res, 400, {
        message: 'Choose a meme and write a reply.',
        code: 'invalid_reply',
      });
      return;
    }

    const captionId = readStringField(parsed, 'captionId');
    const rawText = readStringField(parsed, 'text');
    if (
      captionId === undefined ||
      captionId.length === 0 ||
      rawText === undefined
    ) {
      sendJson(res, 400, {
        message: 'Choose a meme and write a reply.',
        code: 'invalid_reply',
      });
      return;
    }

    const sanitized = sanitizeCaptionText(rawText);
    if (!sanitized.ok) {
      sendJson(res, 400, {
        message: sanitized.error ?? 'That reply is invalid.',
        code: 'invalid_reply',
      });
      return;
    }
    const text = sanitized.text.trim();
    if (text.length < 2 || text.length > REPLY_MAX_LENGTH) {
      sendJson(res, 400, {
        message: `Replies must be between 2 and ${REPLY_MAX_LENGTH} characters.`,
        code: 'invalid_reply_length',
      });
      return;
    }

    const target = currentEntries().find((entry) => entry.id === captionId);
    if (target === undefined) {
      sendJson(res, 404, {
        message: 'That meme is no longer on the docket.',
        code: 'caption_not_found',
      });
      return;
    }
    if (target.isClerk === true) {
      sendJson(res, 400, {
        message: "The Clerk's Exhibits are house content and do not take replies.",
        code: 'clerk_reply_not_allowed',
      });
      return;
    }

    const authorKey = `${captionId}:${PREVIEW_USER.userId}`;
    if (previewReplyAuthors.has(authorKey)) {
      sendJson(res, 409, {
        message: 'You already replied to this meme. One reply per meme, counselor.',
        code: 'already_replied',
      });
      return;
    }

    const image = resolvePreviewImage(parsed);
    if (!tryConsumeContentPost()) {
      sendJson(res, 429, {
        message: CONTENT_POST_LIMIT_MESSAGE,
        code: CONTENT_POST_RATE_CODE,
      });
      return;
    }

    previewReplyAuthors.add(authorKey);
    previewReplyCounter += 1;
    const reply: MemeReply = {
      id: `r:${DATE_KEY}:preview-${previewReplyCounter}`,
      captionId,
      authorName: PREVIEW_USER.username,
      text,
      createdAt: Date.now(),
    };
    if (image.imageUrl !== undefined) {
      reply.imageUrl = image.imageUrl;
    }
    if (image.imageAlt !== undefined) {
      reply.imageAlt = image.imageAlt;
    }
    const replies = previewReplies[captionId] ?? [];
    replies.push(reply);
    previewReplies[captionId] = replies;
    sendJson(res, 200, {
      status: 'ok',
      reply,
      replyCount: replies.length,
    });
    return;
  }

  if (pathname === '/api/vote') {
    const parsed = parseJsonBody(rawBody);
    if (!isRecord(parsed)) {
      sendJson(res, 400, {
        message: 'A caption is required to vote.',
        code: 'invalid_vote',
      });
      return;
    }

    const captionId = readStringField(parsed, 'captionId');
    if (captionId === undefined || captionId.length === 0) {
      sendJson(res, 400, {
        message: 'A caption is required to vote.',
        code: 'invalid_vote',
      });
      return;
    }

    const clicked: Reaction =
      readStringField(parsed, 'reaction') === 'L' ? 'L' : 'W';
    const current = previewReactions[captionId];
    const next = toggleReaction(current, clicked);

    if (current === 'W') {
      previewTally[captionId] = Math.max(0, (previewTally[captionId] ?? 0) - 1);
    } else if (current === 'L') {
      previewLosses[captionId] = Math.max(0, (previewLosses[captionId] ?? 0) - 1);
    }
    if (next === 'W') {
      previewTally[captionId] = (previewTally[captionId] ?? 0) + 1;
    } else if (next === 'L') {
      previewLosses[captionId] = (previewLosses[captionId] ?? 0) + 1;
    }
    if (next === undefined) {
      delete previewReactions[captionId];
    } else {
      previewReactions[captionId] = next;
    }
    previewTotalVotes = previewTotalReactions();
    previewHasVoted = Object.keys(previewReactions).length > 0;

    sendJson(res, 200, {
      status: 'ok',
      tallies: { ...previewTally },
      losses: { ...previewLosses },
      totalVotes: previewTotalVotes,
      player: PREVIEW_PLAYER,
      reaction: next ?? null,
    });
    return;
  }

  if (pathname === '/api/report') {
    sendJson(res, 200, { status: 'ok', hidden: false });
    return;
  }

  if (pathname === '/api/share') {
    const parsed = parseJsonBody(rawBody);
    const kind = isRecord(parsed)
      ? readStringField(parsed, 'kind') ?? 'result'
      : 'result';
    const text = buildPreviewShareText(kind);
    sendJson(res, 200, { status: 'ok', text });
    return;
  }

  if (pathname === '/api/subscribe') {
    sendJson(res, 200, { status: 'ok' });
    return;
  }

  if (pathname === '/api/exhibit/upload') {
    const parsed = parseJsonBody(rawBody);
    const dataUrl = isRecord(parsed)
      ? readStringField(parsed, 'dataUrl')
      : undefined;
    if (dataUrl !== undefined && dataUrl.startsWith('data:image/')) {
      sendJson(res, 200, {
        status: 'ok',
        imageUrl: dataUrl,
        imageAlt: 'Uploaded meme image',
      });
      return;
    }
    const catalog = getExhibitById('gavel');
    sendJson(res, 200, {
      status: 'ok',
      imageUrl: catalog?.file ?? '/exhibits/gavel.svg',
      imageAlt: catalog?.alt ?? 'A wooden judge gavel.',
    });
    return;
  }

  if (pathname === '/api/resolve-post') {
    const catalog = getExhibitById('gavel');
    sendJson(res, 200, {
      status: 'ok',
      imageUrl: catalog?.file ?? '/exhibits/gavel.svg',
      imageAlt: 'Preview post image',
    });
    return;
  }

  if (pathname === '/api/funnel') {
    sendJson(res, 200, { status: 'ok' });
    return;
  }

  sendJson(res, 404, {
    message: `No preview route for ${req.method} ${pathname}.`,
    code: 'preview_not_found',
  });
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  syncPreviewSession(Date.now());
  const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);
  if (url.pathname.startsWith('/api/')) {
    await handleApi(req, res, url);
    return;
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    await serveStatic(url.pathname, res);
    return;
  }
  sendText(res, 405, 'Method not allowed');
}

const server = createServer((req, res) => {
  void handleRequest(req, res).catch(() => {
    sendJson(res, 500, {
      message: 'The local preview server hit an unexpected error.',
      code: 'preview_error',
    });
  });
});

server.listen(PORT, HOST, () => {
  const baseUrl = `http://${HOST}:${PORT}`;
  console.log(
    `[preview] MEMEJURY local preview harness (${SESSION} session, serverNow ${new Date(
      SERVER_NOW
    ).toISOString()})`
  );
  console.log(`[preview] Static root: ${CLIENT_DIR}`);
  console.log(`[preview] Preview URL: ${baseUrl}/game.html?screen=court`);
  console.log(
    `[preview] Deep links: ${baseUrl}/game.html?screen=gallery | ${baseUrl}/game.html?screen=leaders | ${baseUrl}/game.html?screen=you`
  );
});

function shutdown(): void {
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
