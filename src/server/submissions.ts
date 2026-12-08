import { context, media, realtime, redis } from '@devvit/web/server';
import type { CaptionDeleteResponse, CaptionSubmitResponse } from '../shared/api';
import { AURA_PER_SUBMISSION, IMAGE_MAX_BYTES as MAX_IMAGE_BYTES, SUBMIT_XP } from '../shared/constants';
import { getExhibitById } from '../shared/exhibits';
import { currentSession, isoWeekKey } from '../shared/phases';
import {
  sanitizeCaptionText,
  validateImageDataUrl,
  validateImageUrl,
} from '../shared/scoring';
import type {
  CaptionEntry,
  CaseTimeline,
  SubmitCaptionRequest,
  SubmitImageInput,
} from '../shared/types';
import { captionIdFor, getCaseState, getSubmission } from './caseService';
import { enforceContentPostLimit } from './contentPosts';
import { fail, isApiFailure } from './errors';
import { trackFunnel } from './funnel';
import { keys } from './keys';
import {
  applyAward,
  getPlayerProfile,
  getPlayerView,
  recordParticipation,
  unlockAchievements,
} from './players';
import { checkRateLimit } from './rateLimit';
import type { UserRef } from './types';

export type ResolvedImage = {
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
};

type SubmissionTimeline = Pick<CaseTimeline, 'submissionsCloseAt'>;

const CLOSED_MESSAGE =
  'Submissions are closed. The jury is still deliberating.';
const IMAGE_FAILED_MESSAGE =
  'That image could not be imported. Use a direct Reddit image URL or choose a file from your device.';

function stripControlCharacters(value: string): string {
  let result = '';
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const isControl = code <= 31 || (code >= 127 && code <= 159);
    if (!isControl) {
      result += value.charAt(index);
    }
  }
  return result;
}

function safeAlt(alt: string | undefined): string | undefined {
  if (alt === undefined) {
    return undefined;
  }
  const trimmed = stripControlCharacters(alt).trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  return trimmed.slice(0, 120);
}

function resolveLibraryImage(
  assetId: string | undefined,
  alt: string | undefined
): ResolvedImage {
  if (assetId === undefined || assetId.length === 0) {
    throw fail(IMAGE_FAILED_MESSAGE, 400, 'image_upload_failed');
  }
  const exhibit = getExhibitById(assetId);
  if (exhibit === undefined) {
    throw fail(IMAGE_FAILED_MESSAGE, 400, 'image_upload_failed');
  }
  return {
    imageAssetId: exhibit.id,
    imageUrl: exhibit.file,
    imageAlt: safeAlt(alt) ?? exhibit.alt,
  };
}

function isRedditCdnUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return host.endsWith('.redd.it');
  } catch {
    return false;
  }
}

function exhibitIdFromPath(path: string): string {
  const withoutPrefix = path.slice('/exhibits/'.length);
  const withoutExtension = withoutPrefix.replace(
    /\.(?:svg|png|jpe?g|webp|gif)$/i,
    ''
  );
  const segments = withoutExtension.split('/');
  return segments[0] ?? withoutExtension;
}

export async function resolveImage(
  image: SubmitImageInput | undefined,
  alt: string | undefined,
  userId?: string
): Promise<ResolvedImage> {
  if (image === undefined) {
    return {};
  }

  if (image.kind === 'library') {
    return resolveLibraryImage(image.assetId, alt);
  }

  if (image.kind === 'data') {
    const dataUrl = image.dataUrl;
    if (dataUrl === undefined || dataUrl.trim().length === 0) {
      throw fail(
        'Choose an image from your device first.',
        400,
        'invalid_image_data'
      );
    }
    const dataValidation = validateImageDataUrl(dataUrl);
    if (dataValidation.tooLarge === true) {
      throw fail(
        'That image is larger than 20 MB. Please choose a smaller image.',
        400,
        'image_too_large'
      );
    }
    if (
      !dataValidation.ok ||
      dataValidation.mime === undefined ||
      dataValidation.bytes === undefined
    ) {
      throw fail(
        'Use a PNG, JPEG, WEBP, or GIF image. Other file types are not supported.',
        400,
        'invalid_image_format'
      );
    }
    if (dataValidation.bytes > MAX_IMAGE_BYTES) {
      throw fail(
        'That image is larger than 20 MB. Please choose a smaller image.',
        400,
        'image_too_large'
      );
    }
    if (
      userId !== undefined &&
      !(await checkRateLimit(userId, 'image-file-upload', 30, 86400))
    ) {
      throw fail(
        'You can upload up to 30 images per day. Please try again tomorrow.',
        429,
        'image_upload_rate_limited'
      );
    }
    try {
      const asset = await media.upload({
        url: dataUrl,
        type: dataValidation.mime === 'image/gif' ? 'gif' : 'image',
      });
      const resolved: ResolvedImage = { imageUrl: asset.mediaUrl };
      const imageAlt = safeAlt(alt);
      if (imageAlt !== undefined) {
        resolved.imageAlt = imageAlt;
      }
      return resolved;
    } catch {
      throw fail(
        'That image could not be uploaded. Try a JPEG or PNG under 20 MB.',
        400,
        'image_upload_failed'
      );
    }
  }

  const rawUrl = image.url;
  if (rawUrl === undefined) {
    throw fail(IMAGE_FAILED_MESSAGE, 400, 'image_upload_failed');
  }

  const validation = validateImageUrl(rawUrl);
  if (!validation.ok || validation.url === undefined) {
    throw fail(IMAGE_FAILED_MESSAGE, 400, 'image_upload_failed');
  }

  const url = validation.url;
  if (url.startsWith('/exhibits/')) {
    return resolveLibraryImage(exhibitIdFromPath(url), alt);
  }

  if (isRedditCdnUrl(url)) {
    const resolved: ResolvedImage = { imageUrl: url };
    const imageAlt = safeAlt(alt);
    if (imageAlt !== undefined) {
      resolved.imageAlt = imageAlt;
    }
    return resolved;
  }

  if (
    userId !== undefined &&
    !(await checkRateLimit(userId, 'image-url-upload', 10, 86400))
  ) {
    throw fail(
      'You can import up to 10 images per day. Try a direct Reddit image or choose a file from your device.',
      429,
      'image_upload_rate_limited'
    );
  }

  try {
    const asset = await media.upload({ url, type: 'image' });
    const resolved: ResolvedImage = { imageUrl: asset.mediaUrl };
    const imageAlt = safeAlt(alt);
    if (imageAlt !== undefined) {
      resolved.imageAlt = imageAlt;
    }
    return resolved;
  } catch {
    throw fail(IMAGE_FAILED_MESSAGE, 400, 'image_upload_failed');
  }
}

function applyImage(entry: CaptionEntry, image: ResolvedImage): CaptionEntry {
  const next: CaptionEntry = {
    id: entry.id,
    caseId: entry.caseId,
    dateKey: entry.dateKey,
    sessionId: entry.sessionId,
    authorId: entry.authorId,
    authorName: entry.authorName,
    isClerk: entry.isClerk,
    text: entry.text,
    createdAt: entry.createdAt,
    votes: entry.votes,
  };
  if (entry.removed !== undefined) {
    next.removed = entry.removed;
  }
  if (entry.reportCount !== undefined) {
    next.reportCount = entry.reportCount;
  }
  if (entry.pointsAwarded !== undefined) {
    next.pointsAwarded = entry.pointsAwarded;
  }
  if (image.imageUrl !== undefined) {
    next.imageUrl = image.imageUrl;
  }
  if (image.imageAssetId !== undefined) {
    next.imageAssetId = image.imageAssetId;
  }
  if (image.imageAlt !== undefined) {
    next.imageAlt = image.imageAlt;
  }
  return next;
}

function createEntry(
  id: string,
  caseId: string,
  dateKey: string,
  sessionId: string,
  user: UserRef,
  text: string,
  createdAt: number,
  image: ResolvedImage
): CaptionEntry {
  const base: CaptionEntry = {
    id,
    caseId,
    dateKey,
    sessionId,
    authorId: user.userId,
    authorName: user.username,
    isClerk: false,
    text,
    createdAt,
    votes: 0,
  };
  return applyImage(base, image);
}

async function saveCaption(dateKey: string, entry: CaptionEntry): Promise<void> {
  await redis.hSet(keys.caseCaptions(dateKey), {
    [entry.id]: JSON.stringify(entry),
  });
}

async function buildResponse(
  user: UserRef,
  entry: CaptionEntry,
  timeline: SubmissionTimeline
): Promise<CaptionSubmitResponse> {
  return {
    status: 'ok',
    entry: { ...entry, votes: 0 },
    player: await getPlayerView(user.userId, user.username),
    nextPhaseAt: timeline.submissionsCloseAt,
  };
}

async function announceSubmission(dateKey: string): Promise<void> {
  try {
    await realtime.send(`memecourt-${context.postId ?? dateKey}`, {
      type: 'submission',
      dateKey,
    });
  } catch {
    // Realtime is best-effort and must not block a submission.
  }
}

async function unlockSubmissionAchievements(user: UserRef): Promise<void> {
  const profile = await getPlayerProfile(user.userId);
  if (profile === undefined) {
    return;
  }
  await unlockAchievements(user.userId, {
    submissions: profile.submissions,
    wins: profile.wins,
    votesReceived: profile.votesReceived,
    streak: profile.streak,
    battleWins: profile.battleWins,
    isChampion: false,
  });
}

async function submitCaptionImpl(
  user: UserRef,
  body: SubmitCaptionRequest,
  now: number
): Promise<CaptionSubmitResponse> {
  const session = currentSession(now);
  const sessionId = session.sessionId;
  const dateKey = session.dateKey;
  const caseState = await getCaseState(sessionId, now);
  if (!caseState.canPost) {
    throw fail(CLOSED_MESSAGE, 409, 'submissions_closed');
  }

  const sanitized = sanitizeCaptionText(body.text);
  if (!sanitized.ok) {
    throw fail(sanitized.error ?? 'Caption is invalid.', 400, 'invalid_caption');
  }

  const existing = await getSubmission(sessionId, user.userId);
  const image = await resolveImage(body.image, body.imageAlt, user.userId);

  if (existing !== undefined) {
    const edited = applyImage(
      { ...existing, text: sanitized.text },
      image
    );
    await saveCaption(sessionId, edited);
    return buildResponse(user, edited, caseState.timeline);
  }

  await enforceContentPostLimit(user.userId);

  const id = captionIdFor(sessionId);
  const entry = createEntry(
    id,
    caseState.caseDef.id,
    dateKey,
    sessionId,
    user,
    sanitized.text,
    now,
    image
  );

  await saveCaption(sessionId, entry);
  const first = await redis.hSetNX(
    keys.caseSubmitted(sessionId),
    user.userId,
    id
  );

  if (first === 0) {
    try {
      await redis.hDel(keys.caseCaptions(sessionId), [id]);
    } catch {
      // The concurrent winner remains authoritative even if cleanup fails.
    }
    const current = await getSubmission(sessionId, user.userId);
    if (current === undefined) {
      throw fail(
        'Your submission changed while saving. Please try again.',
        409,
        'submission_conflict'
      );
    }
    const edited = applyImage({ ...current, text: sanitized.text }, image);
    await saveCaption(sessionId, edited);
    return buildResponse(user, edited, caseState.timeline);
  }

  await recordParticipation(user.userId, user.username, sessionId);
  await applyAward(user.userId, user.username, `${sessionId}:submit`, {
    points: SUBMIT_XP,
    aura: AURA_PER_SUBMISSION,
    submissions: 1,
    weeklyWeek: isoWeekKey(dateKey),
  });
  await unlockSubmissionAchievements(user);

  await announceSubmission(sessionId);
  await trackFunnel('caption_submitted', now);

  return buildResponse(user, entry, caseState.timeline);
}

export async function submitCaption(
  user: UserRef,
  body: SubmitCaptionRequest,
  now: number
): Promise<CaptionSubmitResponse> {
  try {
    return await submitCaptionImpl(user, body, now);
  } catch (error) {
    if (isApiFailure(error)) {
      throw error;
    }
    throw fail('Something went wrong in the court.', 500, 'internal_error');
  }
}

async function deleteCaptionImpl(
  user: UserRef,
  now: number
): Promise<CaptionDeleteResponse> {
  const session = currentSession(now);
  const sessionId = session.sessionId;
  const caseState = await getCaseState(sessionId, now);
  if (!caseState.canPost) {
    throw fail(CLOSED_MESSAGE, 409, 'submissions_closed');
  }

  const existing = await getSubmission(sessionId, user.userId);
  if (existing === undefined) {
    return { status: 'ok' };
  }

  await redis.hDel(keys.caseCaptions(sessionId), [existing.id]);
  await redis.hDel(keys.caseSubmitted(sessionId), [user.userId]);
  return { status: 'ok' };
}

export async function deleteCaption(
  user: UserRef,
  now: number
): Promise<CaptionDeleteResponse> {
  try {
    return await deleteCaptionImpl(user, now);
  } catch (error) {
    if (isApiFailure(error)) {
      throw error;
    }
    throw fail('Something went wrong in the court.', 500, 'internal_error');
  }
}
