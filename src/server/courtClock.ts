import { context, redis } from '@devvit/web/server';
import { getCaseForSession } from '../shared/cases';
import {
  currentSession,
  getSessionTimeline,
  isoWeekKey,
  previousDateKey,
  previousSessionId,
  sessionDateKey,
  utcDateKey,
} from '../shared/phases';
import {
  ensureCaseMeta,
  loadCaptionEntries,
  setPostId,
} from './caseService';
import { keys } from './keys';
import { getPlayerProfile } from './players';
import { readRunoff } from './runoff';
import {
  composeVerdictComment,
  createDailyPost,
  postCommentSafe,
  setUserFlairSafe,
  stickyCommentSafe,
} from './redditIntegration';
import type { CourtClockResult } from './types';
import { getVerdict } from './verdict';

export type DailyPostResult = {
  postId?: string;
  created: boolean;
};

const LOCK_STALE_MS = 60_000;
const RUNOFF_NOTICE_MESSAGE =
  "🆕 Today's case is open for meme upload while the jury finishes yesterday's runoff.";
const MAX_STREAK_FLAIRS = 20;

async function acquireLock(name: string, now: number): Promise<boolean> {
  const key = keys.lock(name);
  const first = await redis.hSetNX(key, 'owner', String(now));
  if (first === 1) {
    return true;
  }

  const ownerRaw = await redis.hGet(key, 'owner');
  const owner = ownerRaw === undefined ? Number.NaN : Number(ownerRaw);
  const stale = !Number.isFinite(owner) || now - owner > LOCK_STALE_MS;
  if (!stale) {
    return false;
  }

  await redis.hDel(key, ['owner']);
  const retry = await redis.hSetNX(key, 'owner', String(now));
  return retry === 1;
}

async function releaseLock(name: string): Promise<void> {
  try {
    await redis.hDel(keys.lock(name), ['owner']);
  } catch {
    // A stale lock will be reclaimed after the timeout on the next attempt.
  }
}

function shortError(step: string, error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);
  const trimmed = detail.length > 120 ? `${detail.slice(0, 117)}...` : detail;
  return `${step}: ${trimmed}`;
}

function readPostId(value: string | undefined): string | undefined {
  return value !== undefined && value.length > 0 ? value : undefined;
}

async function readDemoPostId(): Promise<string | undefined> {
  return readPostId(await redis.get(keys.demoPost()));
}

export async function ensureDailyPost(
  dateKey: string,
  now: number
): Promise<DailyPostResult> {
  const meta = await ensureCaseMeta(dateKey, now);
  if (meta.postId !== undefined) {
    return { postId: meta.postId, created: false };
  }

  const lockName = `post:${dateKey}`;
  let locked = false;
  try {
    locked = await acquireLock(lockName, now);
    if (!locked) {
      return { created: false };
    }

    const lockedMeta = await ensureCaseMeta(dateKey, now);
    if (lockedMeta.postId !== undefined) {
      return { postId: lockedMeta.postId, created: false };
    }

    const caseDef = getCaseForSession(dateKey);
    const created = await createDailyPost(caseDef, dateKey);
    if (created === undefined) {
      return { created: false };
    }

    await setPostId(dateKey, created.postId);
    try {
      await redis.set(keys.demoPost(), created.postId, { nx: true });
    } catch {
      // The daily post is persisted; the demo pointer is best-effort.
    }
    return { postId: created.postId, created: true };
  } finally {
    if (locked) {
      await releaseLock(lockName);
    }
  }
}

export async function announceJury(
  dateKey: string,
  now: number
): Promise<boolean> {
  const meta = await ensureCaseMeta(dateKey, now);
  const timeline = getSessionTimeline(dateKey, now);
  if (now < timeline.closesAt) {
    return false;
  }

  const caseTitle = getCaseForSession(dateKey).title;
  const displayDate = sessionDateKey(dateKey);
  const text = `🔒 The court is sealing the record for **${caseTitle}**.\n\nPosting and W/L close for this session. The verdict is published at ${new Date(timeline.resultAt).toISOString().slice(11, 16)} UTC on ${displayDate}. The next session opens immediately after.`;

  let posted = false;

  if (meta.postId !== undefined && meta.juryCommentAt === undefined) {
    const commentId = await postCommentSafe(meta.postId, text);
    if (commentId !== undefined) {
      await redis.hSet(keys.caseMeta(dateKey), {
        juryCommentAt: String(now),
      });
      posted = true;
    }
  }

  const demoPostId = await readDemoPostId();
  if (
    demoPostId !== undefined &&
    demoPostId !== meta.postId &&
    meta.demoJuryCommentAt === undefined
  ) {
    const commentId = await postCommentSafe(demoPostId, text);
    if (commentId !== undefined) {
      await redis.hSet(keys.caseMeta(dateKey), {
        demoJuryCommentAt: String(now),
      });
      posted = true;
    }
  }

  return posted;
}

export async function announceVerdict(
  dateKey: string,
  now: number
): Promise<boolean> {
  const timeline = getSessionTimeline(dateKey, now);
  if (now < timeline.resultAt) {
    return false;
  }

  const verdict = await getVerdict(dateKey, now);
  if (verdict.status === 'pending') {
    return false;
  }

  const meta = await ensureCaseMeta(dateKey, now);
  const comment = composeVerdictComment(verdict, context.subredditName);

  let commented = false;

  if (meta.postId !== undefined && meta.verdictCommentId === undefined) {
    const commentId = await stickyCommentSafe(meta.postId, comment);
    if (commentId !== undefined) {
      await redis.hSet(keys.caseMeta(dateKey), {
        verdictCommentId: commentId,
      });
      commented = true;
    }
  }

  let demoPostId: string | undefined;
  try {
    demoPostId = await readDemoPostId();
  } catch {
    demoPostId = undefined;
  }

  if (
    demoPostId !== undefined &&
    demoPostId !== meta.postId &&
    meta.demoVerdictCommentId === undefined
  ) {
    const commentId = await stickyCommentSafe(demoPostId, comment);
    if (commentId !== undefined) {
      await redis.hSet(keys.caseMeta(dateKey), {
        demoVerdictCommentId: commentId,
      });
      commented = true;
    }
  }

  let championFlairAttempted = false;
  try {
    const entries = await loadCaptionEntries(dateKey, now);
    const authorIds: string[] = [];
    for (const entry of entries) {
      if (entry.isClerk || entry.authorId.length === 0) {
        continue;
      }
      if (!authorIds.includes(entry.authorId)) {
        authorIds.push(entry.authorId);
      }
      if (authorIds.length >= MAX_STREAK_FLAIRS) {
        break;
      }
    }

    for (const authorId of authorIds) {
      const profile = await getPlayerProfile(authorId);
      if (profile === undefined || profile.streak < 3) {
        continue;
      }
      await setUserFlairSafe(
        profile.username,
        `🔥 ${profile.streak}-day streak`,
        '#2f6f6a',
        'light'
      );
    }
  } catch {
    // Streak flair is best-effort and must never block the verdict.
  }

  if (verdict.champion !== undefined) {
    championFlairAttempted = true;
    try {
      await setUserFlairSafe(
        verdict.champion.authorName,
        '⚖️ Daily Champion',
        '#d4a64a',
        'dark'
      );
    } catch {
      // Champion flair is best-effort.
    }
  }

  return commented || championFlairAttempted;
}

async function announceRunoffNotice(
  dateKey: string,
  postId: string | undefined,
  now: number
): Promise<boolean> {
  if (postId === undefined) {
    return false;
  }
  try {
    const todayMeta = await ensureCaseMeta(dateKey, now);
    if (todayMeta.runoffNoticeAt !== undefined) {
      return false;
    }
    const yesterdayMeta = await ensureCaseMeta(
      previousSessionId(dateKey),
      now
    );
    if (readRunoff(yesterdayMeta) === undefined) {
      return false;
    }
    const commentId = await postCommentSafe(postId, RUNOFF_NOTICE_MESSAGE);
    if (commentId === undefined) {
      return false;
    }
    await redis.hSet(keys.caseMeta(dateKey), {
      runoffNoticeAt: String(now),
    });
    return true;
  } catch {
    return false;
  }
}

export async function awardWeeklyFlair(now: number): Promise<void> {
  const today = new Date(now);
  if (today.getUTCDay() !== 1) {
    return;
  }

  const week = isoWeekKey(previousDateKey(utcDateKey(now)));
  const lockName = `weekly-flair:${week}`;
  let locked = false;
  try {
    locked = await acquireLock(lockName, now);
    if (!locked) {
      return;
    }

    const entries = await redis.zRange(keys.lbWeekly(week), 0, -1, {
      by: 'rank',
    });
    let top: { member: string; score: number } | undefined;
    for (const entry of entries) {
      if (top === undefined || entry.score > top.score) {
        top = entry;
      }
    }
    if (top === undefined) {
      return;
    }

    const profile = await getPlayerProfile(top.member);
    if (profile === undefined) {
      return;
    }

    await setUserFlairSafe(
      profile.username,
      '👑 Weekly Chief Justice',
      '#7a241d',
      'light'
    );
  } finally {
    if (locked) {
      await releaseLock(lockName);
    }
  }
}

export async function runCourtClock(now: number): Promise<CourtClockResult> {
  const current = currentSession(now);
  const sessionId = current.sessionId;
  const dateKey = current.dateKey;
  const errors: string[] = [];

  let postId: string | undefined;
  let createdPost = false;
  try {
    const result = await ensureDailyPost(sessionId, now);
    postId = result.postId;
    createdPost = result.created;
  } catch (error) {
    errors.push(shortError('ensureDailyPost', error));
  }

  let demoPostId: string | undefined;
  try {
    demoPostId = await readDemoPostId();
  } catch (error) {
    errors.push(shortError('readDemoPostId', error));
  }

  let juryAnnounced = false;
  try {
    juryAnnounced = await announceJury(sessionId, now);
  } catch (error) {
    errors.push(shortError('announceJury', error));
  }

  let verdictComputed = false;
  let cursor = sessionId;
  for (let offset = 0; offset < 2; offset += 1) {
    cursor = previousSessionId(cursor);
    try {
      const verdict = await getVerdict(cursor, now);
      const announced = await announceVerdict(cursor, now);
      if (announced || verdict.status !== 'pending') {
        verdictComputed = true;
      }
    } catch (error) {
      errors.push(shortError(`announceVerdict:${cursor}`, error));
    }
  }

  try {
    await announceRunoffNotice(sessionId, postId, now);
  } catch (error) {
    errors.push(shortError('announceRunoffNotice', error));
  }

  try {
    await awardWeeklyFlair(now);
  } catch (error) {
    errors.push(shortError('awardWeeklyFlair', error));
  }

  const result: CourtClockResult = {
    dateKey,
    sessionId,
    createdPost,
    juryAnnounced,
    verdictComputed,
    errors,
  };
  if (postId !== undefined) {
    result.postId = postId;
  }
  if (demoPostId !== undefined) {
    result.demoPostId = demoPostId;
  }
  return result;
}