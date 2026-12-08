import { randomUUID } from 'node:crypto';
import { redis } from '@devvit/web/server';
import type { RepliesResponse, ReplyResponse } from '../shared/api';
import { sanitizeCaptionText } from '../shared/scoring';
import type { MemeReply, SubmitImageInput } from '../shared/types';
import {
  getCaptionEntry,
  getCaseState,
  parseCaptionDate,
} from './caseService';
import { enforceContentPostLimit } from './contentPosts';
import { fail } from './errors';
import { keys } from './keys';
import { resolveImage } from './submissions';
import type { UserRef } from './types';

const MAX_REPLY_LENGTH = 180;
const MAX_REPLIES_PER_MEME = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseReply(raw: string, captionId: string): MemeReply | undefined {
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) {
      return undefined;
    }
    const record = value;
    const id = record.id;
    const authorName = record.authorName;
    const text = record.text;
    const createdAt = record.createdAt;
    if (
      typeof id !== 'string' ||
      typeof authorName !== 'string' ||
      typeof text !== 'string' ||
      typeof createdAt !== 'number' ||
      !Number.isFinite(createdAt)
    ) {
      return undefined;
    }
    const reply: MemeReply = {
      id,
      captionId,
      authorName,
      text,
      createdAt,
    };
    const imageUrl = record.imageUrl;
    if (typeof imageUrl === 'string' && imageUrl.length > 0) {
      reply.imageUrl = imageUrl;
    }
    const imageAlt = record.imageAlt;
    if (typeof imageAlt === 'string' && imageAlt.length > 0) {
      reply.imageAlt = imageAlt;
    }
    return reply;
  } catch {
    return undefined;
  }
}

export async function addReply(
  user: UserRef,
  captionId: string,
  text: string,
  image: SubmitImageInput | undefined,
  imageAlt: string | undefined,
  now: number
): Promise<ReplyResponse> {
  const dateKey = parseCaptionDate(captionId);
  if (dateKey === undefined) {
    throw fail(
      "The Clerk's Exhibits are house content and do not take replies.",
      400,
      'clerk_reply_not_allowed'
    );
  }

  const caseState = await getCaseState(dateKey, now);
  if (!caseState.canVote) {
    throw fail(
      'Replies open while the court is in session.',
      409,
      'replies_closed'
    );
  }

  const entry = await getCaptionEntry(dateKey, captionId, now);
  if (entry === undefined || entry.removed === true) {
    throw fail('That meme is no longer on the docket.', 404, 'caption_not_found');
  }

  const sanitized = sanitizeCaptionText(text);
  if (!sanitized.ok) {
    throw fail(sanitized.error ?? 'That reply is invalid.', 400, 'invalid_reply');
  }
  const replyText = sanitized.text.trim();
  if (replyText.length === 0 || replyText.length > MAX_REPLY_LENGTH) {
    throw fail(
      `Replies must be between 2 and ${MAX_REPLY_LENGTH} characters.`,
      400,
      'invalid_reply_length'
    );
  }

  const authorKey = keys.caseReplyAuthors(dateKey, captionId);
  const existingReply = await redis.hGet(authorKey, user.userId);
  if (existingReply !== undefined) {
    throw fail(
      'You already replied to this meme. One reply per meme, counselor.',
      409,
      'already_replied'
    );
  }

  const resolvedImage = await resolveImage(image, imageAlt, user.userId);

  const first = await redis.hSetNX(authorKey, user.userId, '1');
  if (first === 0) {
    throw fail(
      'You already replied to this meme. One reply per meme, counselor.',
      409,
      'already_replied'
    );
  }

  const reply: MemeReply = {
    id: `r:${dateKey}:${randomUUID()}`,
    captionId,
    authorName: user.username,
    text: replyText,
    createdAt: now,
  };
  if (resolvedImage.imageUrl !== undefined) {
    reply.imageUrl = resolvedImage.imageUrl;
  }
  if (resolvedImage.imageAlt !== undefined) {
    reply.imageAlt = resolvedImage.imageAlt;
  }

  try {
    await enforceContentPostLimit(user.userId);
    await redis.hSet(keys.caseReplies(dateKey, captionId), {
      [reply.id]: JSON.stringify(reply),
    });
    const replyCount = await redis.hIncrBy(
      keys.caseReplyCounts(dateKey),
      captionId,
      1
    );
    return { status: 'ok', reply, replyCount };
  } catch (error) {
    try {
      await redis.hDel(authorKey, [user.userId]);
    } catch {
      // Best-effort rollback.
    }
    throw error;
  }
}

export async function getReplies(
  captionId: string
): Promise<RepliesResponse> {
  const dateKey = parseCaptionDate(captionId);
  if (dateKey === undefined) {
    return { status: 'ok', replies: [] };
  }

  try {
    const stored = await redis.hGetAll(keys.caseReplies(dateKey, captionId));
    const replies: MemeReply[] = [];
    for (const raw of Object.values(stored)) {
      const parsed = parseReply(raw, captionId);
      if (parsed !== undefined) {
        replies.push(parsed);
      }
    }
    replies.sort((a, b) => a.createdAt - b.createdAt);
    return { status: 'ok', replies: replies.slice(0, MAX_REPLIES_PER_MEME) };
  } catch {
    return { status: 'ok', replies: [] };
  }
}