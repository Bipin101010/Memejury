import { Hono } from 'hono';
import type { Context } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  CaptionDeleteResponse,
  CaptionSubmitResponse,
  CaseView,
  CertificatesResponse,
  ExhibitUploadResponse,
  FunnelResponse,
  GalleryResponse,
  HealthResponse,
  InitResponse,
  LeaderboardResponse,
  ProfileHistoryEntry,
  ProfileResponse,
  RepliesResponse,
  ReplyResponse,
  ReportResponse,
  RunoffVoteRequest,
  RunoffVoteResponse,
  ShareResponse,
  SubscribeResponse,
  VerdictResponse,
  VoteResponse,
} from '../../shared/api';
import { getCaseForSession } from '../../shared/cases';
import { validateImageUrl, weightedNetScore } from '../../shared/scoring';
import { titleForRank } from '../../shared/titles';
import {
  currentSession,
  parseSessionId,
  previousSessionId,
  sessionDateKey,
} from '../../shared/phases';
import type {
  ReplyRequest,
  ReportRequest,
  ShareRequest,
  SubmitCaptionRequest,
  VerdictView,
  VoteRequest,
} from '../../shared/types';
import {
  ensureCaseMeta,
  getBallot,
  getCaptionEntry,
  getCaseState,
  getHasVoted,
  getLosses,
  getSubmission,
  getSubmissionCount,
  getTallies,
  getTotalVotes,
  loadCaptionEntries,
  parseCaptionDate,
} from '../caseService';
import { getCertificates } from '../certificates';
import { fail, jsonError } from '../errors';
import { isFunnelEvent, trackFunnel } from '../funnel';
import { getLeaderboard } from '../leaderboards';
import { reportCaption } from '../moderation';
import { addReply, getReplies } from '../replies';
import { getCaseHistory, getPlayerView } from '../players';
import { checkRateLimit } from '../rateLimit';
import {
  getCurrentUserInfo,
  shareAsUser,
  subscribeCurrent,
} from '../redditIntegration';
import { deleteCaption, resolveImage, submitCaption } from '../submissions';
import type { UserRef } from '../types';
import { castRunoffVote, getVerdict } from '../verdict';
import { castVote, getGallery } from '../voting';

export const api = new Hono();

async function requireUser(): Promise<UserRef> {
  const userId = context.userId;
  if (!userId) {
    throw fail('Sign in to Reddit to take part in the case.', 401, 'auth_required');
  }
  const username =
    context.username ?? (await reddit.getCurrentUsername()) ?? 'anonymous';
  return { userId, username };
}

async function viewer(): Promise<UserRef> {
  return {
    userId: context.userId ?? '',
    username: context.username ?? 'anonymous',
  };
}

async function readBody<T>(c: Context): Promise<T> {
  try {
    return await c.req.json<T>();
  } catch {
    throw fail('Invalid request body.', 400, 'invalid_json');
  }
}

function sanitizeShareText(value: string, maxLength?: number): string {
  const cleaned = value
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/`/g, '')
    .replace(/@[A-Za-z0-9_.-]+/g, '')
    .replace(/^[ \t]*#+[ \t]*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (maxLength === undefined) {
    return cleaned;
  }
  return cleaned.slice(0, maxLength).trimEnd();
}

type ShareDraft = {
  text: string;
  sessionId: string;
};

async function leaderboardTitle(userId: string, now: number): Promise<string | undefined> {
  try {
    const board = await getLeaderboard('all', userId, now);
    const rank = board.you?.rank;
    return rank !== undefined && rank !== null
      ? titleForRank(rank).title
      : undefined;
  } catch {
    return undefined;
  }
}

async function buildResultShare(
  user: UserRef,
  now: number
): Promise<ShareDraft> {
  const history = await getCaseHistory(user.userId, 1);
  const entry = history[0];
  if (entry !== undefined) {
    const caseTitle = sanitizeShareText(entry.caseTitle);
    const caption = sanitizeShareText(entry.caption, 300);
    const votes = Math.max(0, Math.trunc(entry.votes));
    const player = await getPlayerView(user.userId, user.username);
    const rankTitle = await leaderboardTitle(user.userId, now);
    const lines = [
      `âš–ï¸ MEMEJURY â€” ${caseTitle}`,
      `My meme: "${caption}"`,
    ];
    if (entry.rank > 0) {
      lines.push(`${votes} W Â· rank #${entry.rank}`);
    } else {
      lines.push(`${votes} W`);
    }
    lines.push(
      `Title: ${rankTitle ?? player.levelTitle} Â· Aura: ${player.aura ?? 0}`
    );
    lines.push('Every meme deserves a verdict.');
    return {
      text: lines.join('\n'),
      sessionId: entry.sessionId ?? currentSession(now).sessionId,
    };
  }

  const current = currentSession(now);
  const submission = await getSubmission(current.sessionId, user.userId);
  if (submission === undefined) {
    throw fail(
      'Submit a meme before sharing your result.',
      400,
      'no_result'
    );
  }
  const caseTitle = sanitizeShareText(
    getCaseForSession(current.sessionId).title
  );
  const tallies = await getTallies(current.sessionId);
  const votes = Math.max(
    0,
    Math.trunc(tallies[submission.id] ?? submission.votes)
  );
  const caption = sanitizeShareText(submission.text, 300);
  const text = [
    `âš–ï¸ MEMEJURY â€” ${caseTitle}`,
    `My meme: "${caption}"`,
    `${votes} W`,
    'Every meme deserves a verdict.',
  ].join('\n');
  return { text, sessionId: current.sessionId };
}

async function buildBadgeShare(
  user: UserRef,
  now: number
): Promise<ShareDraft> {
  const history = await getCaseHistory(user.userId, 1);
  const entry = history[0];
  if (entry === undefined) {
    throw fail(
      'Post a meme before sharing your title badge.',
      400,
      'no_result'
    );
  }
  const player = await getPlayerView(user.userId, user.username);
  const rankTitle =
    (await leaderboardTitle(user.userId, now)) ?? player.levelTitle;
  const caption = sanitizeShareText(entry.caption, 220);
  const votes = Math.max(0, Math.trunc(entry.votes));
  const caseTitle = sanitizeShareText(entry.caseTitle);
  const text = [
    'âš–ï¸ MEMEJURY â€” TITLE UNLOCKED',
    `${rankTitle} Â· ${player.level} ${player.levelTitle}`,
    `"${caption}" â€” ${votes} W`,
    `Case: ${caseTitle}`,
    `Aura: ${player.aura ?? 0} Â· Streak: ${player.streak}`,
    'Every meme deserves a verdict.',
  ].join('\n');
  return {
    text,
    sessionId: entry.sessionId ?? currentSession(now).sessionId,
  };
}

async function buildMemeShare(
  user: UserRef,
  now: number,
  captionId?: string
): Promise<ShareDraft> {
  const player = await getPlayerView(user.userId, user.username);
  const rankTitle =
    (await leaderboardTitle(user.userId, now)) ?? player.levelTitle;
  const lines = [
    'âš–ï¸ MEMEJURY â€” MY MEME',
    `${rankTitle} Â· Level ${player.level} ${player.levelTitle}`,
    `u/${sanitizeShareText(user.username)}`,
  ];

  if (captionId !== undefined) {
    const parsedSessionId = parseCaptionDate(captionId);
    if (parsedSessionId === undefined) {
      throw fail('That meme could not be found.', 400, 'no_meme');
    }
    const entry = await getCaptionEntry(parsedSessionId, captionId, now);
    if (entry === undefined || entry.authorId !== user.userId) {
      throw fail('That meme is not in your archive.', 400, 'no_meme');
    }
    const wins = Math.max(0, Math.trunc(entry.wins ?? entry.votes));
    const losses = Math.max(0, Math.trunc(entry.losses ?? 0));
    const netScore = Math.trunc(
      entry.netScore ?? weightedNetScore(wins, losses)
    );
    const caseTitle = sanitizeShareText(
      getCaseForSession(parsedSessionId).title
    );
    lines.push(`Meme: "${sanitizeShareText(entry.text, 300)}"`);
    lines.push(`Case: ${caseTitle}`);
    lines.push(`W ${wins} Â· L ${losses} Â· net ${netScore}`);
    lines.push('Every meme deserves a verdict.');
    return { text: lines.join('\n'), sessionId: parsedSessionId };
  }

  const history = await getCaseHistory(user.userId, 1);
  const latest = history[0];
  if (latest === undefined) {
    throw fail('Post and finish a meme before sharing it.', 400, 'no_meme');
  }
  const sessionId = latest.sessionId ?? currentSession(now).sessionId;
  let caption = sanitizeShareText(latest.caption, 300);
  let wins = Math.max(0, Math.trunc(latest.votes));
  let losses = 0;
  let netScore = wins;
  try {
    const entry = await getCaptionEntry(sessionId, latest.captionId, now);
    if (entry !== undefined) {
      caption = sanitizeShareText(entry.text, 300);
      wins = Math.max(0, Math.trunc(entry.wins ?? entry.votes));
      losses = Math.max(0, Math.trunc(entry.losses ?? 0));
      netScore = Math.trunc(
        entry.netScore ?? weightedNetScore(wins, losses)
      );
    }
  } catch {
    // Fall back to the stored history totals.
  }
  lines.push(`Meme: "${caption}"`);
  lines.push(`Case: ${sanitizeShareText(latest.caseTitle)}`);
  lines.push(`W ${wins} Â· L ${losses} Â· net ${netScore}`);
  lines.push('Every meme deserves a verdict.');
  return { text: lines.join('\n'), sessionId };
}

async function buildCertificateShare(
  user: UserRef,
  now: number,
  sessionId?: string
): Promise<ShareDraft> {
  const response = await getCertificates(user.userId);
  const matched =
    sessionId !== undefined
      ? response.certificates.find((item) => item.sessionId === sessionId)
      : undefined;
  const certificate = matched ?? response.certificates[0];
  if (certificate !== undefined) {
    const title = sanitizeShareText(certificate.title);
    const levelTitle = sanitizeShareText(certificate.levelTitle);
    const caption = sanitizeShareText(certificate.caption, 300);
    const caseTitle = sanitizeShareText(certificate.caseTitle);
    const lines = [
      'âš–ï¸ MEMEJURY â€” CERTIFICATE',
      `${title} Â· Level ${certificate.level} ${levelTitle}`,
      `u/${sanitizeShareText(user.username)}`,
      `Meme: "${caption}"`,
      `Case: ${caseTitle}`,
      `Rank #${certificate.rank} Â· W ${certificate.wins} Â· L ${certificate.losses} Â· net ${certificate.netScore}`,
      'Every meme deserves a verdict.',
    ];
    return { text: lines.join('\n'), sessionId: certificate.sessionId };
  }

  const history = await getCaseHistory(user.userId, 1);
  const latest = history[0];
  if (latest === undefined) {
    throw fail(
      'Finish a case before sharing a certificate.',
      400,
      'no_certificate'
    );
  }
  const player = await getPlayerView(user.userId, user.username);
  const rankTitle =
    (await leaderboardTitle(user.userId, now)) ?? player.levelTitle;
  const fallbackSessionId =
    latest.sessionId ?? currentSession(now).sessionId;
  const votes = Math.max(0, Math.trunc(latest.votes));
  const lines = [
    'âš–ï¸ MEMEJURY â€” CERTIFICATE',
    `${rankTitle} Â· Level ${player.level} ${player.levelTitle}`,
    `u/${sanitizeShareText(user.username)}`,
    `Meme: "${sanitizeShareText(latest.caption, 300)}"`,
    `Case: ${sanitizeShareText(latest.caseTitle)}`,
    `W ${votes} Â· L 0 Â· net ${votes}`,
    'Every meme deserves a verdict.',
  ];
  return { text: lines.join('\n'), sessionId: fallbackSessionId };
}

async function buildVerdictShare(now: number): Promise<ShareDraft> {
  const sessionId = previousSessionId(currentSession(now).sessionId);
  const verdict = await getVerdict(sessionId, now);
  const champion = verdict.champion;
  if (champion === undefined) {
    throw fail(
      'The court has no champion to share yet.',
      400,
      'no_verdict'
    );
  }
  const authorName = sanitizeShareText(champion.authorName);
  const caption = sanitizeShareText(champion.text, 300);
  const votes = Math.max(0, Math.trunc(champion.votes));
  const judgeQuip = sanitizeShareText(verdict.judgeQuip);
  const text = [
    'âš–ï¸ MEMEJURY â€” VERDICT',
    `${authorName} won with "${caption}" (${votes} W).`,
    `"${judgeQuip}"`,
    'Every meme deserves a verdict.',
  ].join('\n');
  return { text, sessionId };
}

async function resolveShareParent(
  sessionId: string,
  now: number
): Promise<string> {
  if (parseSessionId(sessionId) !== undefined) {
    const meta = await ensureCaseMeta(sessionId, now);
    if (
      meta.verdictCommentId !== undefined &&
      meta.verdictCommentId.length > 0
    ) {
      return meta.verdictCommentId;
    }
  }
  const postId = context.postId;
  if (postId !== undefined && postId.length > 0) {
    return postId;
  }
  throw fail(
    'Sharing is unavailable right now. Copy your result instead.',
    400,
    'share_parent_unavailable'
  );
}

api.onError((err, c) => jsonError(c, err));

api.get('/init', async (c) => {
  const info = await getCurrentUserInfo();
  const response: InitResponse = {
    type: 'init',
    userId: info.userId,
    username: info.username ?? 'anonymous',
    subredditName: context.subredditName,
    postId: context.postId,
    isModerator: info.isModerator,
    serverNow: Date.now(),
  };
  return c.json<InitResponse>(response);
});

api.get('/health', (c) => {
  const response: HealthResponse = { status: 'ok', now: Date.now() };
  return c.json<HealthResponse>(response);
});

api.get('/case', async (c) => {
  const now = Date.now();
  const session = currentSession(now);
  const sessionId = session.sessionId;
  const state = await getCaseState(sessionId, now);
  const meta = state.meta;
  const viewerRef = await viewer();
  const userId = viewerRef.userId || undefined;

  const entries = await loadCaptionEntries(sessionId, now);
  const submission = userId ? await getSubmission(sessionId, userId) : null;
  const hasVoted = userId ? await getHasVoted(sessionId, userId) : false;
  const submissionCount = await getSubmissionCount(sessionId);
  const captionCount = entries.length;

  const tallies = await getTallies(sessionId);
  const losses = await getLosses(sessionId);
  const totalVotes = await getTotalVotes(sessionId);

  const ballot = state.canVote
    ? await getBallot(sessionId, userId, now)
    : undefined;

  const verdict =
    state.sessionPhase === 'final'
      ? await getVerdict(sessionId, now)
      : null;

  const previousSessionIdValue = previousSessionId(sessionId);
  let previous: CaseView['previous'];
  try {
    const previousCase = getCaseForSession(previousSessionIdValue);
    let previousVerdict: VerdictView | null = null;
    try {
      previousVerdict = await getVerdict(previousSessionIdValue, now);
    } catch {
      previousVerdict = null;
    }
    previous = {
      dateKey: sessionDateKey(previousSessionIdValue),
      case: previousCase,
      verdict: previousVerdict,
    };
  } catch {
    previous = null;
  }

  const player = userId
    ? await getPlayerView(userId, viewerRef.username)
    : undefined;
  const streak = player?.streak ?? 0;

  const response: CaseView = {
    case: state.caseDef,
    timeline: state.timeline,
    phase: state.phase,
    serverNow: now,
    postId: meta.postId,
    submission,
    submissionCount,
    captionCount,
    totalVotes,
    hasVoted,
    ballot,
    tallies,
    losses,
    verdict,
    previous,
    player,
    streak,
    session: session.session,
    sessionId,
    sessionPhase: state.sessionPhase,
    canPost: state.canPost,
    canVote: state.canVote,
    closesAt: state.closesAt,
    resultAt: state.resultAt,
  };
  return c.json<CaseView>(response);
});

api.post('/caption', async (c) => {
  const body = await readBody<SubmitCaptionRequest>(c);
  const user = await requireUser();
  const response = await submitCaption(user, body, Date.now());
  return c.json<CaptionSubmitResponse>(response);
});

api.delete('/caption', async (c) => {
  const user = await requireUser();
  const response = await deleteCaption(user, Date.now());
  return c.json<CaptionDeleteResponse>(response);
});

api.post('/vote', async (c) => {
  const body = await readBody<VoteRequest>(c);
  if (
    typeof body.caseId !== 'string' ||
    body.caseId.length === 0 ||
    typeof body.captionId !== 'string' ||
    body.captionId.length === 0
  ) {
    throw fail(
      'Choose a case and a meme to react to.',
      400,
      'invalid_vote'
    );
  }
  const reaction = body.reaction === 'L' ? 'L' : 'W';
  const user = await requireUser();
  const response = await castVote(
    user,
    body.caseId,
    body.captionId,
    reaction,
    Date.now()
  );
  return c.json<VoteResponse>(response);
});

api.post('/runoff/vote', async (c) => {
  const body = await readBody<RunoffVoteRequest>(c);
  if (
    typeof body.dateKey !== 'string' ||
    body.dateKey.length === 0 ||
    typeof body.captionId !== 'string' ||
    body.captionId.length === 0
  ) {
    throw fail(
      'Choose a runoff round and a meme to vote for.',
      400,
      'invalid_runoff_vote'
    );
  }
  if (parseSessionId(body.dateKey) === undefined) {
    throw fail('Invalid court session for the runoff.', 400, 'invalid_session');
  }
  const user = await requireUser();
  const response = await castRunoffVote(
    user,
    body.dateKey,
    body.captionId,
    Date.now()
  );
  return c.json<RunoffVoteResponse>(response);
});

api.get('/gallery', async (c) => {
  const now = Date.now();
  const session = c.req.query('session');
  const date = c.req.query('date');
  const caseId = c.req.query('caseId');
  const value =
    session ?? date ?? caseId ?? currentSession(now).sessionId;
  const user = await viewer();
  const response = await getGallery(user, value, now);
  return c.json<GalleryResponse>(response);
});

api.get('/verdict', async (c) => {
  const now = Date.now();
  const session =
    c.req.query('session') ??
    previousSessionId(currentSession(now).sessionId);
  if (parseSessionId(session) === undefined) {
    throw fail('Invalid court session for the verdict.', 400, 'invalid_session');
  }
  const response = await getVerdict(session, now);
  return c.json<VerdictResponse>(response);
});

api.get('/leaderboard', async (c) => {
  const rawBoard = c.req.query('board') ?? 'daily';
  if (rawBoard !== 'daily' && rawBoard !== 'weekly' && rawBoard !== 'all') {
    throw fail(
      'Choose a valid leaderboard: daily, weekly, or all.',
      400,
      'invalid_board'
    );
  }
  const response = await getLeaderboard(rawBoard, context.userId, Date.now());
  return c.json<LeaderboardResponse>(response);
});

api.get('/profile', async (c) => {
  const user = await requireUser();
  const player = await getPlayerView(user.userId, user.username);
  const entries = await getCaseHistory(user.userId, 30);
  const history: ProfileHistoryEntry[] = entries.map((entry) => ({
    dateKey: entry.dateKey,
    caseTitle: entry.caseTitle,
    caption: entry.caption,
    votes: entry.votes,
    rank: entry.rank,
    points: entry.points,
  }));
  const response: ProfileResponse = { player, history };
  return c.json<ProfileResponse>(response);
});

api.get('/certificates', async (c) => {
  const user = await requireUser();
  const response = await getCertificates(user.userId);
  return c.json<CertificatesResponse>(response);
});

api.post('/reply', async (c) => {
  const body = await readBody<ReplyRequest>(c);
  if (
    typeof body.captionId !== 'string' ||
    body.captionId.length === 0 ||
    typeof body.text !== 'string'
  ) {
    throw fail('Choose a meme and write a reply.', 400, 'invalid_reply');
  }
  const user = await requireUser();
  const response = await addReply(
    user,
    body.captionId,
    body.text,
    body.image,
    body.imageAlt,
    Date.now()
  );
  return c.json<ReplyResponse>(response);
});

api.get('/replies', async (c) => {
  const captionId = c.req.query('captionId');
  if (typeof captionId !== 'string' || captionId.length === 0) {
    throw fail('A meme id is required.', 400, 'invalid_caption_id');
  }
  const response = await getReplies(captionId);
  return c.json<RepliesResponse>(response);
});

api.post('/report', async (c) => {
  const body = await readBody<ReportRequest>(c);
  if (
    typeof body.captionId !== 'string' ||
    body.captionId.trim().length === 0 ||
    typeof body.reason !== 'string' ||
    body.reason.trim().length === 0
  ) {
    throw fail(
      'A caption and a reason are required to report.',
      400,
      'invalid_report'
    );
  }
  const user = await requireUser();
  const response = await reportCaption(
    user,
    body.captionId,
    body.reason,
    Date.now()
  );
  return c.json<ReportResponse>(response);
});

api.post('/share', async (c) => {
  const body = await readBody<ShareRequest>(c);
  const user = await requireUser();
  const now = Date.now();
  if (
    body.kind !== 'result' &&
    body.kind !== 'verdict' &&
    body.kind !== 'badge' &&
    body.kind !== 'meme' &&
    body.kind !== 'certificate'
  ) {
    throw fail('Choose what you want to share.', 400, 'invalid_share_kind');
  }
  if (!(await checkRateLimit(user.userId, 'share', 5, 86400))) {
    throw fail(
      'You have shared too many times today. Please try again tomorrow.',
      429,
      'share_rate_limited'
    );
  }
  const captionId =
    typeof body.captionId === 'string' ? body.captionId : undefined;
  const sessionId =
    typeof body.sessionId === 'string' ? body.sessionId : undefined;
  let draft: ShareDraft;
  if (body.kind === 'result') {
    draft = await buildResultShare(user, now);
  } else if (body.kind === 'badge') {
    draft = await buildBadgeShare(user, now);
  } else if (body.kind === 'meme') {
    draft = await buildMemeShare(user, now, captionId);
  } else if (body.kind === 'certificate') {
    draft = await buildCertificateShare(user, now, sessionId);
  } else {
    draft = await buildVerdictShare(now);
  }

  if (body.channel === 'external') {
    await trackFunnel('share_clicked', now);
    const response: ShareResponse = { status: 'ok', text: draft.text };
    return c.json<ShareResponse>(response);
  }

  const parent = await resolveShareParent(draft.sessionId, now);
  const commentId = await shareAsUser(parent, draft.text);
  if (commentId === undefined) {
    throw fail(
      'Sharing to Reddit is unavailable right now. Copy your result instead.',
      502,
      'share_unavailable'
    );
  }
  await trackFunnel('share_clicked', now);
  const response: ShareResponse = {
    status: 'ok',
    commentId,
    text: draft.text,
  };
  return c.json<ShareResponse>(response);
});

api.post('/subscribe', async (c) => {
  const user = await requireUser();
  const now = Date.now();
  if (!(await checkRateLimit(user.userId, 'subscribe', 3, 86400))) {
    throw fail(
      'You can only subscribe a few times per day.',
      429,
      'subscribe_rate_limited'
    );
  }
  const subscribed = await subscribeCurrent();
  if (!subscribed) {
    throw fail(
      'The subscription could not be confirmed. Please try again.',
      502,
      'subscribe_unavailable'
    );
  }
  await trackFunnel('subscribe_clicked', now);
  const response: SubscribeResponse = { status: 'ok' };
  return c.json<SubscribeResponse>(response);
});

function extractRedditPostId(raw: string): string | undefined {
  let value = raw.trim();
  for (let depth = 0; depth < 3; depth += 1) {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      return undefined;
    }
    const nested = parsed.searchParams.get('url');
    if (nested !== null && nested.length > 0) {
      value = nested;
      continue;
    }
    const match = parsed.pathname.match(/\/comments\/([a-z0-9]+)/i);
    return match?.[1];
  }
  return undefined;
}

api.post('/resolve-post', async (c) => {
  const body = await readBody<{ url?: unknown }>(c);
  if (typeof body.url !== 'string' || body.url.trim().length === 0) {
    throw fail('Paste a Reddit post link.', 400, 'invalid_post_url');
  }
  const user = await requireUser();
  if (!(await checkRateLimit(user.userId, 'post-import', 10, 86400))) {
    throw fail(
      'You can import up to 10 post images per day. Please try again tomorrow.',
      429,
      'post_import_rate_limited'
    );
  }
  const postId = extractRedditPostId(body.url);
  if (postId === undefined) {
    throw fail(
      'Use a full Reddit post link with /comments/<postId>/. The /s/ share link is not supported.',
      400,
      'unsupported_post_url'
    );
  }
  try {
    // The SDK's public type is a branded T3 string; the runtime value is t3_<id>.
    const post = await reddit.getPostById(
      `t3_${postId}` as Parameters<typeof reddit.getPostById>[0]
    );
    const imageUrl = post.url;
    const validation = validateImageUrl(imageUrl);
    if (!validation.ok || validation.url === undefined) {
      throw fail(
        'That post does not contain a supported Reddit-hosted image.',
        400,
        'post_has_no_image'
      );
    }
    const response: ExhibitUploadResponse = {
      status: 'ok',
      imageUrl: validation.url,
      imageAlt: post.title.slice(0, 120),
    };
    return c.json<ExhibitUploadResponse>(response);
  } catch (error) {
    if (error instanceof Error && error.message.includes('does not contain')) {
      throw error;
    }
    throw fail(
      'That Reddit post could not be read. Make sure it is a public image post.',
      400,
      'post_resolution_failed'
    );
  }
});

api.post('/exhibit/upload', async (c) => {
  const body = await readBody<{
    url?: unknown;
    dataUrl?: unknown;
    alt?: unknown;
  }>(c);
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : undefined;
  const url = typeof body.url === 'string' ? body.url : undefined;
  if (
    (dataUrl === undefined || dataUrl.trim().length === 0) &&
    (url === undefined || url.trim().length === 0)
  ) {
    throw fail(
      'Choose an image from your device or paste a direct Reddit image URL.',
      400,
      'invalid_image'
    );
  }
  const user = await requireUser();
  if (!(await checkRateLimit(user.userId, 'exhibit-upload', 30, 86400))) {
    throw fail(
      'You can upload up to 30 images per day. Please try again tomorrow.',
      429,
      'exhibit_upload_rate_limited'
    );
  }
  const alt = typeof body.alt === 'string' ? body.alt : undefined;
  const image = await resolveImage(
    dataUrl !== undefined && dataUrl.trim().length > 0
      ? { kind: 'data', dataUrl }
      : { kind: 'url', url: url ?? '' },
    alt,
    user.userId
  );
  if (image.imageUrl === undefined) {
    throw fail(
      'That image could not be imported.',
      400,
      'image_upload_failed'
    );
  }
  const response: ExhibitUploadResponse = {
    status: 'ok',
    imageUrl: image.imageUrl,
  };
  if (image.imageAlt !== undefined) {
    response.imageAlt = image.imageAlt;
  }
  return c.json<ExhibitUploadResponse>(response);
});

api.post('/funnel', async (c) => {
  const body = await readBody<{ event?: unknown }>(c);
  const event = body.event;
  if (typeof event !== 'string' || !isFunnelEvent(event)) {
    throw fail('Unknown funnel event.', 400, 'invalid_funnel_event');
  }
  const now = Date.now();
  const limiterId = context.userId ?? 'anon';
  if (!(await checkRateLimit(limiterId, 'funnel', 120, 3600))) {
    throw fail(
      'Too many funnel events. Please slow down.',
      429,
      'funnel_rate_limited'
    );
  }
  await trackFunnel(event, now);
  const response: FunnelResponse = { status: 'ok' };
  return c.json<FunnelResponse>(response);
});
