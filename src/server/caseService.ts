import { randomUUID } from 'node:crypto';
import { redis } from '@devvit/web/server';
import { getCaseForSession } from '../shared/cases';
import { getClerkExhibitsForCase } from '../shared/clerk';
import { getExhibitById } from '../shared/exhibits';
import { getSessionTimeline, parseSessionId } from '../shared/phases';
import { fnv1a, seededShuffle, weightedNetScore } from '../shared/scoring';
import type {
  CaseDefinition,
  CaseTimeline,
  CaptionEntry,
  Phase,
  PublicCaption,
  Reaction,
  Session,
  SessionPhase,
} from '../shared/types';
import { keys } from './keys';
import type { CaseMeta } from './types';

export type CaseState = {
  dateKey: string;
  sessionId: string;
  session: Session;
  caseDef: CaseDefinition;
  timeline: CaseTimeline;
  phase: Phase;
  sessionPhase: SessionPhase;
  canPost: boolean;
  canVote: boolean;
  closesAt: number;
  resultAt: number;
  meta: CaseMeta;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJson(raw: string | undefined): unknown {
  if (raw === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function readString(
  record: Record<string, unknown>,
  field: string,
  fallback: string
): string {
  const value = record[field];
  return typeof value === 'string' ? value : fallback;
}

function readOptionalString(
  record: Record<string, unknown>,
  field: string
): string | undefined {
  const value = record[field];
  return typeof value === 'string' ? value : undefined;
}

function readNumber(
  record: Record<string, unknown>,
  field: string,
  fallback: number
): number {
  const value = record[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readOptionalNumber(
  record: Record<string, unknown>,
  field: string
): number | undefined {
  const value = record[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readBoolean(
  record: Record<string, unknown>,
  field: string,
  fallback: boolean
): boolean {
  const value = record[field];
  return typeof value === 'boolean' ? value : fallback;
}

function readOptionalBoolean(
  record: Record<string, unknown>,
  field: string
): boolean | undefined {
  const value = record[field];
  return typeof value === 'boolean' ? value : undefined;
}

function parseCaptionEntry(
  raw: string,
  dateKey: string
): CaptionEntry | undefined {
  const value = readJson(raw);
  if (!isRecord(value)) {
    return undefined;
  }
  const id = readString(value, 'id', '');
  if (id.length === 0) {
    return undefined;
  }
  const storedDateKey = readString(value, 'dateKey', '');
  const entry: CaptionEntry = {
    id,
    caseId: readString(value, 'caseId', ''),
    dateKey: storedDateKey.length > 0 ? storedDateKey : dateKey,
    authorId: readString(value, 'authorId', ''),
    authorName: readString(value, 'authorName', ''),
    isClerk: readBoolean(value, 'isClerk', false),
    text: readString(value, 'text', ''),
    createdAt: readNumber(value, 'createdAt', 0),
    votes: Math.max(0, Math.trunc(readNumber(value, 'votes', 0))),
  };

  const sessionId = readOptionalString(value, 'sessionId');
  if (sessionId !== undefined && sessionId.length > 0) {
    entry.sessionId = sessionId;
  }
  const imageUrl = readOptionalString(value, 'imageUrl');
  if (imageUrl !== undefined && imageUrl.length > 0) {
    entry.imageUrl = imageUrl;
  }
  const imageAssetId = readOptionalString(value, 'imageAssetId');
  if (imageAssetId !== undefined && imageAssetId.length > 0) {
    entry.imageAssetId = imageAssetId;
  }
  const imageAlt = readOptionalString(value, 'imageAlt');
  if (imageAlt !== undefined && imageAlt.length > 0) {
    entry.imageAlt = imageAlt;
  }
  const removed = readOptionalBoolean(value, 'removed');
  if (removed !== undefined) {
    entry.removed = removed;
  }
  const reportCount = readOptionalNumber(value, 'reportCount');
  if (reportCount !== undefined) {
    entry.reportCount = Math.max(0, Math.trunc(reportCount));
  }
  const pointsAwarded = readOptionalNumber(value, 'pointsAwarded');
  if (pointsAwarded !== undefined) {
    entry.pointsAwarded = pointsAwarded;
  }
  return entry;
}

export async function getCaseState(
  sessionId: string,
  now: number
): Promise<CaseState> {
  const parsed = parseSessionId(sessionId);
  if (parsed === undefined) {
    throw new Error(`Invalid court session "${sessionId}"`);
  }
  const sessionTimeline = getSessionTimeline(sessionId, now);
  const caseDef = getCaseForSession(sessionId);
  const meta = await ensureCaseMeta(sessionId, now);
  const phase: Phase =
    sessionTimeline.phase === 'open' ? 'voting' : 'final';

  return {
    dateKey: parsed.dateKey,
    sessionId,
    session: parsed.session,
    caseDef,
    timeline: {
      dateKey: parsed.dateKey,
      opensAt: sessionTimeline.opensAt,
      submissionsCloseAt: sessionTimeline.closesAt,
      verdictAt: sessionTimeline.resultAt,
      phase,
      closesAt: sessionTimeline.closesAt,
      middayAt: sessionTimeline.resultAt,
    },
    phase,
    sessionPhase: sessionTimeline.phase,
    canPost: sessionTimeline.canPost,
    canVote: sessionTimeline.canVote,
    closesAt: sessionTimeline.closesAt,
    resultAt: sessionTimeline.resultAt,
    meta,
  };
}

export async function ensureCaseMeta(
  sessionId: string,
  now: number
): Promise<CaseMeta> {
  const parsed = parseSessionId(sessionId);
  if (parsed === undefined) {
    throw new Error(`Invalid court session "${sessionId}"`);
  }
  const caseDef = getCaseForSession(sessionId);
  const key = keys.caseMeta(sessionId);

  let record: Record<string, string>;
  try {
    record = await redis.hGetAll(key);
  } catch {
    record = {};
  }

  try {
    await redis.hSetNX(key, 'caseId', caseDef.id);
    await redis.hSetNX(key, 'createdAt', String(now));
  } catch {
    // The metadata hash may be unavailable; fall back to parsed values.
  }

  try {
    record = await redis.hGetAll(key);
  } catch {
    // Keep the values from the first read attempt.
  }

  const rawCaseId = record.caseId;
  const meta: CaseMeta = {
    caseId:
      rawCaseId !== undefined && rawCaseId.length > 0
        ? rawCaseId
        : caseDef.id,
    sessionId,
    dateKey: parsed.dateKey,
    createdAt: parseMetaNumber(record.createdAt, now),
  };

  const postId = record.postId;
  if (postId !== undefined && postId.length > 0) {
    meta.postId = postId;
  }
  const verdictCommentId = record.verdictCommentId;
  if (verdictCommentId !== undefined && verdictCommentId.length > 0) {
    meta.verdictCommentId = verdictCommentId;
  }
  const demoVerdictCommentId = record.demoVerdictCommentId;
  if (demoVerdictCommentId !== undefined && demoVerdictCommentId.length > 0) {
    meta.demoVerdictCommentId = demoVerdictCommentId;
  }

  const juryCommentAt = parseMetaOptionalNumber(record.juryCommentAt);
  if (juryCommentAt !== undefined) {
    meta.juryCommentAt = juryCommentAt;
  }
  const demoJuryCommentAt = parseMetaOptionalNumber(record.demoJuryCommentAt);
  if (demoJuryCommentAt !== undefined) {
    meta.demoJuryCommentAt = demoJuryCommentAt;
  }
  const verdictComputedAt = parseMetaOptionalNumber(record.verdictComputedAt);
  if (verdictComputedAt !== undefined) {
    meta.verdictComputedAt = verdictComputedAt;
  }
  const runoffStage = parseMetaOptionalNumber(record.runoffStage);
  if (runoffStage !== undefined) {
    meta.runoffStage = Math.trunc(runoffStage);
  }
  const runoffStartedAt = parseMetaOptionalNumber(record.runoffStartedAt);
  if (runoffStartedAt !== undefined) {
    meta.runoffStartedAt = runoffStartedAt;
  }
  const runoffEndsAt = parseMetaOptionalNumber(record.runoffEndsAt);
  if (runoffEndsAt !== undefined) {
    meta.runoffEndsAt = runoffEndsAt;
  }
  const runoffCandidates = parseMetaStringArray(record.runoffCandidates);
  if (runoffCandidates !== undefined) {
    meta.runoffCandidates = runoffCandidates;
  }
  const runoffNoticeAt = parseMetaOptionalNumber(record.runoffNoticeAt);
  if (runoffNoticeAt !== undefined) {
    meta.runoffNoticeAt = runoffNoticeAt;
  }

  return meta;
}

function parseMetaNumber(raw: string | undefined, fallback: number): number {
  if (raw === undefined) {
    return fallback;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function parseMetaOptionalNumber(raw: string | undefined): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function parseMetaStringArray(raw: string | undefined): string[] | undefined {
  const value = readJson(raw);
  if (!Array.isArray(value)) {
    return undefined;
  }
  const result: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0) {
      result.push(item);
    }
  }
  return result;
}

export async function setPostId(
  dateKey: string,
  postId: string
): Promise<void> {
  await redis.hSet(keys.caseMeta(dateKey), { postId });
}

export async function loadCaptionEntries(
  sessionId: string,
  now: number
): Promise<CaptionEntry[]> {
  const parsed = parseSessionId(sessionId);
  if (parsed === undefined) {
    throw new Error(`Invalid court session "${sessionId}"`);
  }
  const sessionTimeline = getSessionTimeline(sessionId, now);
  const caseDef = getCaseForSession(sessionId);
  const tallies = await getTallies(sessionId);
  const lossTallies = await getLosses(sessionId);
  const replyCounts = await getReplyCounts(sessionId);

  const entries: CaptionEntry[] = [];
  try {
    const stored = await redis.hGetAll(keys.caseCaptions(sessionId));
    for (const raw of Object.values(stored)) {
      const entry = parseCaptionEntry(raw, parsed.dateKey);
      if (entry === undefined) {
        continue;
      }
      const wins = tallies[entry.id] ?? 0;
      const losses = lossTallies[entry.id] ?? 0;
      entry.wins = wins;
      entry.losses = losses;
      entry.netScore = weightedNetScore(wins, losses);
      entry.votes = wins;
      entry.replyCount = replyCounts[entry.id] ?? 0;
      entry.sessionId = sessionId;
      entries.push(entry);
    }
  } catch {
    // A failed hash read yields only the court clerk exhibits.
  }

  entries.sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return a.createdAt - b.createdAt;
    }
    if (a.id < b.id) {
      return -1;
    }
    if (a.id > b.id) {
      return 1;
    }
    return 0;
  });

  const exhibits = getClerkExhibitsForCase(caseDef, 4);
  exhibits.forEach((exhibit, index) => {
    const id = `clerk:${caseDef.id}:${exhibit.id}`;
    const wins = tallies[id] ?? 0;
    const losses = lossTallies[id] ?? 0;
    const entry: CaptionEntry = {
      id,
      caseId: caseDef.id,
      dateKey: parsed.dateKey,
      sessionId,
      authorId: 'clerk',
      authorName: 'The Court Clerk',
      isClerk: true,
      text: exhibit.text,
      createdAt: sessionTimeline.opensAt + index,
      votes: wins,
      wins,
      losses,
      netScore: weightedNetScore(wins, losses),
      replyCount: 0,
    };
    if (exhibit.imageAssetId !== undefined) {
      entry.imageAssetId = exhibit.imageAssetId;
    }
    if (exhibit.imageAlt !== undefined) {
      entry.imageAlt = exhibit.imageAlt;
    }
    const catalogEntry = getExhibitById(exhibit.id);
    if (catalogEntry !== undefined) {
      entry.imageUrl = catalogEntry.file;
    }
    entries.push(entry);
  });

  return entries;
}

export async function getTallies(
  dateKey: string
): Promise<Record<string, number>> {
  const tallies: Record<string, number> = {};
  try {
    const stored = await redis.hGetAll(keys.caseTally(dateKey));
    for (const [id, raw] of Object.entries(stored)) {
      const value = Number(raw);
      if (Number.isFinite(value) && value >= 0) {
        tallies[id] = value;
      }
    }
  } catch {
    return {};
  }
  return tallies;
}

export async function getLosses(
  dateKey: string
): Promise<Record<string, number>> {
  const losses: Record<string, number> = {};
  try {
    const stored = await redis.hGetAll(keys.caseLosses(dateKey));
    for (const [id, raw] of Object.entries(stored)) {
      const value = Number(raw);
      if (Number.isFinite(value) && value >= 0) {
        losses[id] = value;
      }
    }
  } catch {
    return {};
  }
  return losses;
}

export async function getReplyCounts(
  dateKey: string
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  try {
    const stored = await redis.hGetAll(keys.caseReplyCounts(dateKey));
    for (const [id, raw] of Object.entries(stored)) {
      const value = Number(raw);
      if (Number.isFinite(value) && value >= 0) {
        counts[id] = value;
      }
    }
  } catch {
    return {};
  }
  return counts;
}

export async function getViewerReactions(
  dateKey: string,
  userId: string
): Promise<Record<string, Reaction>> {
  const reactions: Record<string, Reaction> = {};
  try {
    const stored = await redis.hGetAll(keys.caseReactions(dateKey, userId));
    for (const [captionId, raw] of Object.entries(stored)) {
      if (raw === 'W' || raw === 'L') {
        reactions[captionId] = raw;
      }
    }
  } catch {
    return {};
  }
  return reactions;
}

export async function getTotalVotes(dateKey: string): Promise<number> {
  try {
    const raw = await redis.get(keys.caseTotalVotes(dateKey));
    if (typeof raw === 'string' && raw.length > 0) {
      const value = Number(raw);
      if (Number.isFinite(value) && value >= 0) {
        return Math.trunc(value);
      }
    }
  } catch {
    // Fall back to summing the per-caption tallies.
  }

  const tallies = await getTallies(dateKey);
  const losses = await getLosses(dateKey);
  let total = 0;
  for (const value of Object.values(tallies)) {
    total += value;
  }
  for (const value of Object.values(losses)) {
    total += value;
  }
  return Math.max(0, Math.trunc(total));
}

export async function getBallot(
  dateKey: string,
  viewerId: string | undefined,
  now: number
): Promise<PublicCaption[]> {
  const entries = await loadCaptionEntries(dateKey, now);
  const visible = entries.filter((entry) => entry.removed !== true);
  const reactions =
    viewerId !== undefined ? await getViewerReactions(dateKey, viewerId) : {};
  const seed = fnv1a(
    `${viewerId ?? 'anonymous'}:${dateKey}:${entries[0]?.caseId ?? dateKey}`
  );
  const shuffled = seededShuffle(visible, seed);
  return shuffled.map((entry) =>
    toPublicCaption(entry, viewerId, undefined, undefined, reactions[entry.id])
  );
}

export async function getCaptionEntry(
  dateKey: string,
  captionId: string,
  now: number
): Promise<CaptionEntry | undefined> {
  const entries = await loadCaptionEntries(dateKey, now);
  return entries.find((entry) => entry.id === captionId);
}

export function captionIdFor(dateKey: string): string {
  return `c:${dateKey}:${randomUUID()}`;
}

export function parseCaptionDate(id: string): string | undefined {
  const parts = id.split(':');
  if (parts.length < 3) {
    return undefined;
  }
  if (parts[0] !== 'c') {
    return undefined;
  }
  const sessionId = parts[1];
  if (sessionId === undefined || parseSessionId(sessionId) === undefined) {
    return undefined;
  }
  return sessionId;
}

export function toPublicCaption(
  entry: CaptionEntry,
  viewerId: string | undefined,
  votes?: number,
  rank?: number,
  viewerReaction?: Reaction
): PublicCaption {
  const caption: PublicCaption = {
    id: entry.id,
    text: entry.text,
    isClerk: entry.isClerk,
    isOwn: viewerId !== undefined && entry.authorId === viewerId,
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
  if (entry.wins !== undefined) {
    caption.wins = entry.wins;
  }
  if (entry.losses !== undefined) {
    caption.losses = entry.losses;
  }
  if (entry.netScore !== undefined) {
    caption.netScore = entry.netScore;
  }
  if (entry.replyCount !== undefined) {
    caption.replyCount = entry.replyCount;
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
  return caption;
}

export async function getSubmission(
  dateKey: string,
  userId: string
): Promise<CaptionEntry | undefined> {
  try {
    const captionId = await redis.hGet(keys.caseSubmitted(dateKey), userId);
    if (typeof captionId !== 'string' || captionId.length === 0) {
      return undefined;
    }
    return await getCaptionEntry(dateKey, captionId, Date.now());
  } catch {
    return undefined;
  }
}

export async function getSubmissionCount(dateKey: string): Promise<number> {
  try {
    const fields = await redis.hKeys(keys.caseSubmitted(dateKey));
    return fields.length;
  } catch {
    return 0;
  }
}

export async function getHasVoted(
  dateKey: string,
  userId: string
): Promise<boolean> {
  try {
    const fields = await redis.hKeys(keys.caseReactions(dateKey, userId));
    return fields.length > 0;
  } catch {
    return false;
  }
}
