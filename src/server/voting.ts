import { context, realtime, redis } from '@devvit/web/server';
import type { GalleryResponse, VoteResponse } from '../shared/api';
import { getCaseForSession } from '../shared/cases';
import { VOTE_CAST_XP } from '../shared/constants';
import {
  currentSession,
  isoWeekKey,
  parseSessionId,
  previousSessionId,
} from '../shared/phases';
import { feedHotScore, toggleReaction } from '../shared/scoring';
import type { CaptionEntry, Reaction, VerdictView } from '../shared/types';
import {
  getCaseState,
  getCaptionEntry,
  getHasVoted,
  getLosses,
  getTallies,
  getTotalVotes,
  getViewerReactions,
  loadCaptionEntries,
  toPublicCaption,
} from './caseService';
import { fail, isApiFailure } from './errors';
import { trackFunnel } from './funnel';
import { keys } from './keys';
import { applyAward, getPlayerView } from './players';
import { checkRateLimit } from './rateLimit';
import type { UserRef } from './types';
import { getVerdict } from './verdict';

const REACTION_LOCK_STALE_MS = 5_000;

function resolveGallerySession(value: string, now: number): string {
  if (parseSessionId(value) !== undefined) {
    return value;
  }
  const current = currentSession(now);
  const previous = previousSessionId(current.sessionId);
  try {
    if (value === getCaseForSession(current.sessionId).id) {
      return current.sessionId;
    }
    if (value === getCaseForSession(previous).id) {
      return previous;
    }
  } catch {
    return current.sessionId;
  }
  return current.sessionId;
}

function normalizeReaction(value: Reaction | undefined): Reaction {
  return value === 'L' ? 'L' : 'W';
}

async function acquireReactionLock(name: string, now: number): Promise<boolean> {
  const key = keys.lock(name);
  try {
    const first = await redis.hSetNX(key, 'owner', String(now));
    if (first === 1) {
      return true;
    }
    const ownerRaw = await redis.hGet(key, 'owner');
    const owner = ownerRaw === undefined ? Number.NaN : Number(ownerRaw);
    const stale =
      !Number.isFinite(owner) || now - owner > REACTION_LOCK_STALE_MS;
    if (!stale) {
      return false;
    }
    await redis.hDel(key, ['owner']);
    const retry = await redis.hSetNX(key, 'owner', String(now));
    return retry === 1;
  } catch {
    // If the lock itself is unavailable, never block a legitimate reaction.
    return true;
  }
}

async function releaseReactionLock(name: string): Promise<void> {
  try {
    await redis.hDel(keys.lock(name), ['owner']);
  } catch {
    // A stale lock is reclaimed by the next reaction after the takeover window.
  }
}

async function adjustTally(
  key: string,
  captionId: string,
  delta: number
): Promise<void> {
  if (delta === 0) {
    return;
  }
  const next = await redis.hIncrBy(key, captionId, delta);
  if (next < 0) {
    await redis.hSet(key, { [captionId]: '0' });
  }
}

async function adjustTotal(sessionId: string, delta: number): Promise<void> {
  if (delta === 0) {
    return;
  }
  const key = keys.caseTotalVotes(sessionId);
  const next = await redis.incrBy(key, delta);
  if (next < 0) {
    await redis.set(key, '0');
  }
}

export async function castVote(
  user: UserRef,
  caseId: string,
  captionId: string,
  reaction: Reaction = 'W',
  now: number
): Promise<VoteResponse> {
  void caseId;
  const session = currentSession(now);
  const sessionId = session.sessionId;
  const dateKey = session.dateKey;
  const caseState = await getCaseState(sessionId, now);
  if (!caseState.canVote) {
    throw fail(
      'W/L voting is not open for this case, counselor.',
      409,
      'voting_closed'
    );
  }

  if (!(await checkRateLimit(user.userId, 'vote', 120, 3600))) {
    throw fail(
      'You are reacting too quickly. Please slow down and try again soon.',
      429,
      'vote_rate_limited'
    );
  }

  const chosenReaction = normalizeReaction(reaction);
  const entry = await getCaptionEntry(sessionId, captionId, now);
  if (entry === undefined || entry.removed === true) {
    throw fail(
      'That meme is no longer on the docket, counselor.',
      404,
      'caption_not_found'
    );
  }

  if (entry.isClerk !== true && entry.authorId === user.userId) {
    throw fail(
      "You can't give your own meme a W or L, counselor.",
      400,
      'self_vote'
    );
  }

  const lockName = `reaction:${sessionId}:${user.userId}:${captionId}`;
  if (!(await acquireReactionLock(lockName, now))) {
    throw fail('Please wait a moment and try again.', 409, 'reaction_locked');
  }

  try {
    const reactionsKey = keys.caseReactions(sessionId, user.userId);
    const currentRaw = await redis.hGet(reactionsKey, captionId);
    const current: Reaction | undefined =
      currentRaw === 'W' || currentRaw === 'L' ? currentRaw : undefined;
    const next = toggleReaction(current, chosenReaction);
    const previousReactionCount = await redis.hLen(reactionsKey);

    const winsKey = keys.caseTally(sessionId);
    const lossesKey = keys.caseLosses(sessionId);

    if (next === undefined) {
      await redis.hDel(reactionsKey, [captionId]);
      if (current === 'W') {
        await adjustTally(winsKey, captionId, -1);
      } else if (current === 'L') {
        await adjustTally(lossesKey, captionId, -1);
      }
      await adjustTotal(sessionId, -1);
    } else if (current === undefined) {
      await redis.hSet(reactionsKey, { [captionId]: next });
      await adjustTally(next === 'W' ? winsKey : lossesKey, captionId, 1);
      await adjustTotal(sessionId, 1);
    } else if (current !== next) {
      await redis.hSet(reactionsKey, { [captionId]: next });
      await adjustTally(winsKey, captionId, next === 'W' ? 1 : -1);
      await adjustTally(lossesKey, captionId, next === 'L' ? 1 : -1);
    }

    if (previousReactionCount === 0 && next !== undefined) {
      await applyAward(user.userId, user.username, `${sessionId}:vote-cast`, {
        points: VOTE_CAST_XP,
        weeklyWeek: isoWeekKey(dateKey),
      });
    }

    const tallies = await getTallies(sessionId);
    const losses = await getLosses(sessionId);
    const totalVotes = await getTotalVotes(sessionId);

    try {
      await realtime.send(`memecourt-${context.postId ?? sessionId}`, {
        type: 'reaction',
        dateKey,
        sessionId,
        totalVotes,
      });
    } catch {
      // Realtime is best-effort and must not block a reaction.
    }

    await trackFunnel('vote_cast', now);

    return {
      status: 'ok',
      tallies,
      losses,
      totalVotes,
      player: await getPlayerView(user.userId, user.username),
      reaction: next ?? null,
    };
  } finally {
    await releaseReactionLock(lockName);
  }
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

async function getGalleryImpl(
  user: UserRef,
  sessionOrCaseId: string,
  now: number
): Promise<GalleryResponse> {
  const sessionId = resolveGallerySession(sessionOrCaseId, now);
  const caseState = await getCaseState(sessionId, now);
  const entries = await loadCaptionEntries(sessionId, now);
  const tallies = await getTallies(sessionId);
  const losses = await getLosses(sessionId);
  const hasVoted =
    user.userId.length > 0 ? await getHasVoted(sessionId, user.userId) : false;
  const reactions =
    user.userId.length > 0
      ? await getViewerReactions(sessionId, user.userId)
      : {};

  const active = entries.filter((entry) => entry.removed !== true);
  const ordered = [...active].sort((a, b) =>
    compareFeedEntries(a, b, user.userId, tallies, losses, now)
  );

  // Aggregate W/L is public; the final verdict still waits for the deadline.
  const captions = ordered.map((entry) =>
    toPublicCaption(
      entry,
      user.userId,
      tallies[entry.id] ?? entry.wins ?? entry.votes ?? 0,
      undefined,
      reactions[entry.id]
    )
  );

  let verdict: VerdictView | null = null;
  if (caseState.sessionPhase === 'final') {
    try {
      verdict = await getVerdict(sessionId, now);
    } catch {
      verdict = null;
    }
  }

  return {
    phase: caseState.phase,
    captions,
    tallies,
    losses,
    totalVotes: await getTotalVotes(sessionId),
    hasVoted,
    verdict,
  };
}

export async function getGallery(
  user: UserRef,
  sessionOrCaseId: string,
  now: number
): Promise<GalleryResponse> {
  try {
    return await getGalleryImpl(user, sessionOrCaseId, now);
  } catch (error) {
    if (isApiFailure(error)) {
      throw error;
    }
    throw fail(
      'The gallery could not be loaded. Please try again.',
      500,
      'gallery_unavailable'
    );
  }
}
