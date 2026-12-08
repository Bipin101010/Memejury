import { redis } from '@devvit/web/server';
import { getCaseForSession } from '../shared/cases';
import { getJudgeQuip } from '../shared/judge';
import {
  getSessionTimeline,
  isoWeekKey,
  parseSessionId,
  sessionDateKey,
} from '../shared/phases';
import {
  auraForResult,
  captionPoints,
  computeDailyRank,
  fnv1a,
  weightedNetScore,
} from '../shared/scoring';
import type { DailyRankResult, RankedEntry } from '../shared/scoring';
import type {
  CaptionEntry,
  PublicCaption,
  RunoffVoteResponse,
  VerdictView,
} from '../shared/types';
import {
  ensureCaseMeta,
  getCaseState,
  getSubmissionCount,
  getTallies,
  loadCaptionEntries,
  toPublicCaption,
} from './caseService';
import type { CaseState } from './caseService';
import { archiveCertificate } from './certificates';
import { fail } from './errors';
import { keys } from './keys';
import {
  addCaseHistory,
  applyAward,
  getPlayerProfile,
  unlockAchievements,
} from './players';
import {
  RUNOFF_MINUTES,
  clearRunoff,
  getRunoffCandidates,
  pickTiebreakWinner,
  readRunoff,
  saveRunoff,
  tallyRunoffStage,
} from './runoff';
import type { RunoffState } from './runoff';
import type { UserRef, VerdictTopEntry } from './types';

type VerdictCaption = PublicCaption & {
  authorName: string;
  votes: number;
};

const PENDING_MESSAGE =
  'The court is still in session. The Judge rules at the deadline.';
const REVIEW_MESSAGE = 'The judge is reviewing the record.';
const CLERK_ONLY_MESSAGE =
  'The gallery heard only from the Clerk today. Be the first defendant in the next case.';
const LOCK_STALE_MS = 60_000;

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

function readNumber(
  record: Record<string, unknown>,
  field: string,
  fallback: number
): number {
  const value = record[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readBoolean(
  record: Record<string, unknown>,
  field: string,
  fallback: boolean
): boolean {
  const value = record[field];
  return typeof value === 'boolean' ? value : fallback;
}

function readOptionalString(
  record: Record<string, unknown>,
  field: string
): string | undefined {
  const value = record[field];
  return typeof value === 'string' ? value : undefined;
}

function readOptionalNumber(
  record: Record<string, unknown>,
  field: string
): number | undefined {
  const value = record[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readOptionalBoolean(
  record: Record<string, unknown>,
  field: string
): boolean | undefined {
  const value = record[field];
  return typeof value === 'boolean' ? value : undefined;
}

function readVerdictStatus(
  value: unknown
): VerdictView['status'] | undefined {
  if (value === 'computed' || value === 'pending' || value === 'empty') {
    return value;
  }
  return undefined;
}

function parsePublicCaption(record: Record<string, unknown>): PublicCaption {
  const caption: PublicCaption = {
    id: readString(record, 'id', ''),
    text: readString(record, 'text', ''),
    isClerk: readBoolean(record, 'isClerk', false),
  };
  const imageUrl = readOptionalString(record, 'imageUrl');
  if (imageUrl !== undefined) {
    caption.imageUrl = imageUrl;
  }
  const imageAssetId = readOptionalString(record, 'imageAssetId');
  if (imageAssetId !== undefined) {
    caption.imageAssetId = imageAssetId;
  }
  const imageAlt = readOptionalString(record, 'imageAlt');
  if (imageAlt !== undefined) {
    caption.imageAlt = imageAlt;
  }
  const isOwn = readOptionalBoolean(record, 'isOwn');
  if (isOwn !== undefined) {
    caption.isOwn = isOwn;
  }
  const votes = readOptionalNumber(record, 'votes');
  if (votes !== undefined) {
    caption.votes = votes;
  }
  const wins = readOptionalNumber(record, 'wins');
  if (wins !== undefined) {
    caption.wins = wins;
  }
  const losses = readOptionalNumber(record, 'losses');
  if (losses !== undefined) {
    caption.losses = losses;
  }
  const netScore = readOptionalNumber(record, 'netScore');
  if (netScore !== undefined) {
    caption.netScore = netScore;
  }
  const replyCount = readOptionalNumber(record, 'replyCount');
  if (replyCount !== undefined) {
    caption.replyCount = replyCount;
  }
  const rank = readOptionalNumber(record, 'rank');
  if (rank !== undefined) {
    caption.rank = rank;
  }
  return caption;
}

function parseVerdictCaption(value: unknown): VerdictCaption | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const base = parsePublicCaption(value);
  if (base.id.length === 0) {
    return undefined;
  }
  return {
    ...base,
    authorName: readString(value, 'authorName', ''),
    votes: Math.max(0, Math.trunc(readNumber(value, 'votes', 0))),
  };
}

function parseVerdictTop(value: unknown): VerdictTopEntry | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const base = parsePublicCaption(value);
  if (base.id.length === 0) {
    return undefined;
  }
  const rank = Math.trunc(readNumber(value, 'rank', 0));
  if (rank <= 0) {
    return undefined;
  }
  return {
    ...base,
    authorName: readString(value, 'authorName', ''),
    votes: Math.max(0, Math.trunc(readNumber(value, 'votes', 0))),
    rank,
  };
}

function parseStoredVerdict(raw: string | undefined): VerdictView | undefined {
  const value = readJson(raw);
  if (!isRecord(value)) {
    return undefined;
  }
  const status = readVerdictStatus(value.status);
  if (status === undefined) {
    return undefined;
  }
  const caseId = readString(value, 'caseId', '');
  if (caseId.length === 0) {
    return undefined;
  }
  const dateKey = readString(value, 'dateKey', '');
  if (dateKey.length === 0) {
    return undefined;
  }
  const topRaw = value.top;
  if (!Array.isArray(topRaw)) {
    return undefined;
  }
  const top: VerdictTopEntry[] = [];
  for (const item of topRaw) {
    const parsed = parseVerdictTop(item);
    if (parsed !== undefined) {
      top.push(parsed);
    }
  }
  const sessionId = readOptionalString(value, 'sessionId');
  const parsed = sessionId !== undefined ? parseSessionId(sessionId) : undefined;
  const verdict: VerdictView = {
    caseId,
    dateKey,
    status,
    top,
    totalVotes: Math.max(0, Math.trunc(readNumber(value, 'totalVotes', 0))),
    submissionCount: Math.max(
      0,
      Math.trunc(readNumber(value, 'submissionCount', 0))
    ),
    judgeQuip: readString(value, 'judgeQuip', ''),
    computedAt: readNumber(value, 'computedAt', 0),
  };
  if (sessionId !== undefined) {
    verdict.sessionId = sessionId;
  }
  if (parsed !== undefined) {
    verdict.session = parsed.session;
  }
  const champion = parseVerdictCaption(value.champion);
  if (champion !== undefined) {
    verdict.champion = champion;
  }
  const galleryFavorite = parseVerdictCaption(value.galleryFavorite);
  if (galleryFavorite !== undefined) {
    verdict.galleryFavorite = galleryFavorite;
  }
  const tieBreakNote = readOptionalString(value, 'tieBreakNote');
  if (tieBreakNote !== undefined) {
    verdict.tieBreakNote = tieBreakNote;
  }
  const championIsClerk = readOptionalBoolean(value, 'championIsClerk');
  if (championIsClerk !== undefined) {
    verdict.championIsClerk = championIsClerk;
  }
  const message = readOptionalString(value, 'message');
  if (message !== undefined) {
    verdict.message = message;
  }
  return verdict;
}

async function readStoredVerdict(
  dateKey: string
): Promise<VerdictView | undefined> {
  try {
    const raw = await redis.get(keys.caseVerdict(dateKey));
    return parseStoredVerdict(raw);
  } catch {
    return undefined;
  }
}

function createPendingVerdict(
  dateKey: string,
  caseId: string,
  submissionCount: number,
  message: string,
  runoff?: { stage: number; endsAt: number }
): VerdictView {
  const parsed = parseSessionId(dateKey);
  const verdict: VerdictView = {
    caseId,
    dateKey: parsed?.dateKey ?? dateKey,
    sessionId: dateKey,
    status: 'pending',
    top: [],
    totalVotes: 0,
    submissionCount,
    judgeQuip: '',
    computedAt: 0,
    message,
  };
  if (parsed !== undefined) {
    verdict.session = parsed.session;
  }
  if (runoff !== undefined) {
    verdict.runoffStage = runoff.stage;
    verdict.runoffEndsAt = runoff.endsAt;
  }
  return verdict;
}

function reorderRanked(
  ranked: readonly RankedEntry[],
  winnerId: string | undefined
): RankedEntry[] {
  const ordered = ranked.map((row) => ({ entry: row.entry, rank: row.rank }));
  if (winnerId !== undefined) {
    const index = ordered.findIndex((row) => row.entry.id === winnerId);
    const winner = index >= 0 ? ordered[index] : undefined;
    if (index > 0 && winner !== undefined) {
      ordered.splice(index, 1);
      ordered.unshift(winner);
    }
  }
  return ordered.map((row, index) => ({ entry: row.entry, rank: index + 1 }));
}

type FinalizeOptions = {
  runoffWinnerId?: string;
  tieBreakNote?: string;
};

async function finalizeVerdict(
  dateKey: string,
  caseState: CaseState,
  ranking: DailyRankResult,
  playerEntries: readonly CaptionEntry[],
  totalReactions: number,
  now: number,
  options: FinalizeOptions = {}
): Promise<VerdictView> {
  const ordered = reorderRanked(ranking.ranked, options.runoffWinnerId);
  for (const row of ordered) {
    await awardRankedEntry(
      dateKey,
      caseState,
      row.entry,
      row.rank,
      ordered.length,
      now
    );
  }

  const top = ordered
    .slice(0, 3)
    .map((row) => toVerdictTop(row.entry, row.rank));
  const championEntry = ordered[0]?.entry;
  const galleryEntry = ranking.galleryFavorite;
  const seedId = championEntry?.id ?? galleryEntry?.id ?? 'empty';
  const parsed = parseSessionId(dateKey);
  const verdict: VerdictView = {
    caseId: caseState.caseDef.id,
    dateKey: parsed?.dateKey ?? dateKey,
    sessionId: dateKey,
    status: 'computed',
    top,
    totalVotes: totalReactions,
    submissionCount: playerEntries.length,
    judgeQuip: getJudgeQuip(fnv1a(`${dateKey}:${seedId}`)),
    computedAt: now,
  };
  if (parsed !== undefined) {
    verdict.session = parsed.session;
  }
  if (championEntry !== undefined) {
    verdict.champion = toVerdictCaption(championEntry);
  }
  if (galleryEntry !== undefined) {
    verdict.galleryFavorite = toVerdictCaption(galleryEntry);
  }
  const tieBreakNote = options.tieBreakNote ?? ranking.tieBreakNote;
  if (tieBreakNote !== undefined) {
    verdict.tieBreakNote = tieBreakNote;
  }

  try {
    await redis.set(keys.caseVerdict(dateKey), JSON.stringify(verdict));
  } catch {
    // The returned verdict remains usable even if the snapshot cannot persist.
  }

  try {
    await redis.hSet(keys.caseMeta(dateKey), {
      verdictComputedAt: String(now),
    });
  } catch {
    // Metadata is best-effort.
  }

  return verdict;
}

async function resolveRunoff(
  dateKey: string,
  caseState: CaseState,
  ranking: DailyRankResult,
  playerEntries: readonly CaptionEntry[],
  totalReactions: number,
  now: number,
  existing: RunoffState | undefined,
  candidates: readonly CaptionEntry[]
): Promise<VerdictView> {
  const timeline = getSessionTimeline(dateKey, now);
  if (existing === undefined) {
    const startedAt = timeline.resultAt;
    const endsAt = startedAt + (RUNOFF_MINUTES[0] ?? 30) * 60_000;
    await saveRunoff(dateKey, {
      stage: 1,
      startedAt,
      endsAt,
      candidates: candidates.map((entry) => entry.id),
    });
    return createPendingVerdict(
      dateKey,
      caseState.caseDef.id,
      playerEntries.length,
      'The court is tied. Runoff round 1 is open for 30 minutes.',
      { stage: 1, endsAt }
    );
  }

  let stage = existing.stage;
  let endsAt = existing.endsAt;
  const candidateIds = existing.candidates;

  for (let step = 0; step < 4; step += 1) {
    if (now < endsAt) {
      return createPendingVerdict(
        dateKey,
        caseState.caseDef.id,
        playerEntries.length,
        `Runoff round ${stage} is open. The jury is choosing again.`,
        { stage, endsAt }
      );
    }

    const tally = await tallyRunoffStage(dateKey, stage, candidateIds);
    if (tally.winnerId !== undefined) {
      await clearRunoff(dateKey);
      return finalizeVerdict(
        dateKey,
        caseState,
        ranking,
        playerEntries,
        totalReactions,
        now,
        {
          runoffWinnerId: tally.winnerId,
          tieBreakNote: 'Runoff decided by the jury',
        }
      );
    }

    if (stage < RUNOFF_MINUTES.length) {
      const nextStage = stage + 1;
      const duration = RUNOFF_MINUTES[nextStage - 1] ?? 1;
      const nextStartedAt = endsAt;
      const nextEndsAt = nextStartedAt + duration * 60_000;
      await saveRunoff(dateKey, {
        stage: nextStage,
        startedAt: nextStartedAt,
        endsAt: nextEndsAt,
        candidates: candidateIds,
      });
      stage = nextStage;
      endsAt = nextEndsAt;
      continue;
    }

    const candidateEntries: CaptionEntry[] = [];
    for (const id of candidateIds) {
      const found = ranking.ranked.find((row) => row.entry.id === id);
      if (found !== undefined) {
        candidateEntries.push(found.entry);
      }
    }
    const tiebreakWinner = pickTiebreakWinner(
      candidateEntries.length > 0 ? candidateEntries : candidates
    );
    await clearRunoff(dateKey);
    const options: FinalizeOptions = {
      tieBreakNote: 'Tie broken by fewer L after three runoff rounds',
    };
    if (tiebreakWinner !== undefined) {
      options.runoffWinnerId = tiebreakWinner.id;
    }
    return finalizeVerdict(
      dateKey,
      caseState,
      ranking,
      playerEntries,
      totalReactions,
      now,
      options
    );
  }

  return createPendingVerdict(
    dateKey,
    caseState.caseDef.id,
    playerEntries.length,
    `Runoff round ${stage} is open. The jury is choosing again.`,
    { stage, endsAt }
  );
}

function authorNameFor(entry: CaptionEntry): string {
  return entry.isClerk ? 'The Court Clerk' : entry.authorName;
}

function toVerdictCaption(entry: CaptionEntry): VerdictCaption {
  return {
    ...toPublicCaption(entry, undefined, entry.votes),
    authorName: authorNameFor(entry),
    votes: entry.votes,
  };
}

function toVerdictTop(entry: CaptionEntry, rank: number): VerdictTopEntry {
  return {
    ...toPublicCaption(entry, undefined, entry.votes, rank),
    authorName: authorNameFor(entry),
    votes: entry.votes,
    rank,
  };
}

async function acquireLock(lockKey: string, now: number): Promise<boolean> {
  try {
    const first = await redis.hSetNX(lockKey, 'owner', String(now));
    if (first === 1) {
      return true;
    }
    const ownerRaw = await redis.hGet(lockKey, 'owner');
    const owner = ownerRaw === undefined ? Number.NaN : Number(ownerRaw);
    const stale = !Number.isFinite(owner) || now - owner > LOCK_STALE_MS;
    if (!stale) {
      return false;
    }
    await redis.hDel(lockKey, ['owner']);
    const retry = await redis.hSetNX(lockKey, 'owner', String(now));
    return retry === 1;
  } catch {
    // Redis lock failures must not block the verdict; awards are idempotent.
    return true;
  }
}

async function persistCaptionAward(
  dateKey: string,
  entry: CaptionEntry,
  votes: number,
  points: number
): Promise<void> {
  const key = keys.caseCaptions(dateKey);
  let base: Record<string, unknown> = {};
  try {
    const raw = await redis.hGet(key, entry.id);
    const parsed = readJson(raw);
    if (isRecord(parsed)) {
      base = parsed;
    }
  } catch {
    // Fall back to the in-memory entry when the stored one cannot be read.
  }
  const updated = {
    ...base,
    ...entry,
    votes,
    wins: votes,
    losses: entry.losses ?? 0,
    netScore: entry.netScore ?? weightedNetScore(votes, entry.losses ?? 0),
    pointsAwarded: points,
  };
  await redis.hSet(key, { [entry.id]: JSON.stringify(updated) });
}

async function awardRankedEntry(
  dateKey: string,
  caseState: CaseState,
  entry: CaptionEntry,
  rank: number,
  playerCount: number,
  now: number
): Promise<void> {
  const votes = Math.max(0, Math.trunc(entry.wins ?? entry.votes));
  const losses = Math.max(0, Math.trunc(entry.losses ?? 0));
  const netScore = Math.trunc(entry.netScore ?? weightedNetScore(votes, losses));
  const placement = rank <= 3 ? rank : undefined;
  const points = captionPoints({ votes, placement });
  const aura = auraForResult({ votes: netScore, rank, playerCount });
  const isChampion = rank === 1;

  try {
    await applyAward(entry.authorId, entry.authorName, `${dateKey}:verdict`, {
      points,
      aura,
      wins: isChampion ? 1 : 0,
      votesReceived: votes,
      bestRank: rank,
      weeklyWeek: isoWeekKey(sessionDateKey(dateKey)),
      daily: { dateKey, votes: netScore },
    });
  } catch {
    // Award persistence is best-effort; the remaining record updates continue.
  }

  try {
    const timeline = getSessionTimeline(dateKey, now);
    await archiveCertificate(
      entry.authorId,
      entry.authorName,
      dateKey,
      entry,
      rank,
      caseState.caseDef.title,
      timeline.resultAt,
      isChampion,
      now
    );
  } catch {
    // Certificate archiving is best-effort; the verdict still stands.
  }

  try {
    await persistCaptionAward(dateKey, entry, votes, points);
  } catch {
    // The verdict snapshot still stands even if the caption hash is unavailable.
  }

  try {
    await addCaseHistory(entry.authorId, {
      dateKey: sessionDateKey(dateKey),
      sessionId: dateKey,
      caseId: caseState.caseDef.id,
      caseTitle: caseState.caseDef.title,
      captionId: entry.id,
      caption: entry.text,
      votes,
      rank,
      points,
      isChampion,
      computedAt: now,
    });
  } catch {
    // Case history is best-effort.
  }

  try {
    const profile = await getPlayerProfile(entry.authorId);
    await unlockAchievements(entry.authorId, {
      submissions: profile?.submissions ?? 0,
      wins: profile?.wins ?? 0,
      votesReceived: profile?.votesReceived ?? 0,
      streak: profile?.streak ?? 0,
      battleWins: profile?.battleWins ?? 0,
      isChampion,
      isFirstWin: isChampion && (profile?.wins ?? 0) === 1,
    });
  } catch {
    // Achievement unlocks are best-effort.
  }
}

export async function getVerdict(
  dateKey: string,
  now: number
): Promise<VerdictView> {
  if (parseSessionId(dateKey) === undefined) {
    throw fail('Invalid date key for the verdict.', 400, 'invalid_date_key');
  }

  const stored = await readStoredVerdict(dateKey);
  if (stored !== undefined) {
    return stored;
  }

  const caseId = getCaseForSession(dateKey).id;
  const timeline = getSessionTimeline(dateKey, now);
  if (now < timeline.resultAt) {
    const submissionCount = await getSubmissionCount(dateKey);
    return createPendingVerdict(
      dateKey,
      caseId,
      submissionCount,
      PENDING_MESSAGE
    );
  }

  return computeVerdict(dateKey, now);
}

export async function computeVerdict(
  dateKey: string,
  now: number
): Promise<VerdictView> {
  if (parseSessionId(dateKey) === undefined) {
    throw fail('Invalid date key for the verdict.', 400, 'invalid_date_key');
  }

  const stored = await readStoredVerdict(dateKey);
  if (stored !== undefined) {
    return stored;
  }

  const lockKey = keys.lock(`verdict:${dateKey}`);
  let locked = false;
  try {
    locked = await acquireLock(lockKey, now);
    if (!locked) {
      const submissionCount = await getSubmissionCount(dateKey);
      return createPendingVerdict(
        dateKey,
        getCaseForSession(dateKey).id,
        submissionCount,
        REVIEW_MESSAGE
      );
    }

    const storedAfterLock = await readStoredVerdict(dateKey);
    if (storedAfterLock !== undefined) {
      return storedAfterLock;
    }

    const caseState = await getCaseState(dateKey, now);
    const entries = await loadCaptionEntries(dateKey, now);
    const tallies = await getTallies(dateKey);
    for (const entry of entries) {
      const tally = tallies[entry.id];
      if (tally !== undefined) {
        entry.votes = Math.max(0, Math.trunc(tally));
      }
    }

    const active = entries.filter((entry) => entry.removed !== true);
    const playerEntries = active.filter((entry) => !entry.isClerk);
    const ranking = computeDailyRank(playerEntries);
    const totalReactions = active.reduce((total, entry) => {
      const wins = Math.max(0, Math.trunc(entry.wins ?? entry.votes));
      const losses = Math.max(0, Math.trunc(entry.losses ?? 0));
      return total + wins + losses;
    }, 0);

    let verdict: VerdictView;
    if (playerEntries.length === 0) {
      const galleryEntry = ranking.galleryFavorite;
      const seedId = galleryEntry?.id ?? 'empty';
      const emptyParsed = parseSessionId(dateKey);
      verdict = {
        caseId: caseState.caseDef.id,
        dateKey: emptyParsed?.dateKey ?? dateKey,
        sessionId: dateKey,
        status: 'empty',
        top: [],
        totalVotes: totalReactions,
        submissionCount: 0,
        judgeQuip: getJudgeQuip(fnv1a(`${dateKey}:${seedId}`)),
        computedAt: now,
        message: CLERK_ONLY_MESSAGE,
      };
      if (galleryEntry !== undefined) {
        verdict.galleryFavorite = toVerdictCaption(galleryEntry);
      }
    } else {
      const topRow = ranking.ranked[0];
      const secondRow = ranking.ranked[1];
      const topPrimary =
        topRow === undefined
          ? undefined
          : (topRow.entry.netScore ?? topRow.entry.votes);
      const secondPrimary =
        secondRow === undefined
          ? undefined
          : (secondRow.entry.netScore ?? secondRow.entry.votes);
      const isTie =
        topPrimary !== undefined &&
        secondPrimary !== undefined &&
        topPrimary === secondPrimary;
      const runoff = readRunoff(caseState.meta);
      if (isTie) {
        const candidates = getRunoffCandidates(ranking.ranked);
        if (candidates.length >= 2) {
          return resolveRunoff(
            dateKey,
            caseState,
            ranking,
            playerEntries,
            totalReactions,
            now,
            runoff,
            candidates
          );
        }
      }
      if (runoff !== undefined) {
        await clearRunoff(dateKey);
      }
      return finalizeVerdict(
        dateKey,
        caseState,
        ranking,
        playerEntries,
        totalReactions,
        now
      );
    }

    try {
      await redis.set(keys.caseVerdict(dateKey), JSON.stringify(verdict));
    } catch {
      // The returned verdict remains usable even if the snapshot cannot persist.
    }

    try {
      await redis.hSet(keys.caseMeta(dateKey), {
        verdictComputedAt: String(now),
      });
    } catch {
      // Metadata is best-effort.
    }

    return verdict;
  } finally {
    if (locked) {
      try {
        await redis.hDel(lockKey, ['owner']);
      } catch {
        // The stale-safe lock will expire on its next acquisition attempt.
      }
    }
  }
}

export async function castRunoffVote(
  user: UserRef,
  dateKey: string,
  captionId: string,
  now: number
): Promise<RunoffVoteResponse> {
  if (parseSessionId(dateKey) === undefined) {
    throw fail('Invalid date key for the runoff.', 400, 'invalid_date_key');
  }
  const timeline = getSessionTimeline(dateKey, now);
  if (now < timeline.resultAt) {
    throw fail('The runoff has not started yet.', 409, 'runoff_not_started');
  }

  // Advance any elapsed runoff rounds before accepting the vote. If this
  // finalizes the case, there is no open round left to vote in.
  await getVerdict(dateKey, now);

  const meta = await ensureCaseMeta(dateKey, now);
  const runoff = readRunoff(meta);
  if (runoff === undefined) {
    throw fail('That runoff round has closed.', 409, 'runoff_closed');
  }
  if (now >= runoff.endsAt) {
    throw fail('That runoff round has closed.', 409, 'runoff_closed');
  }
  if (!runoff.candidates.includes(captionId)) {
    throw fail(
      'That meme is not in the runoff.',
      400,
      'invalid_runoff_candidate'
    );
  }

  const entries = await loadCaptionEntries(dateKey, now);
  const candidate = entries.find((entry) => entry.id === captionId);
  if (candidate === undefined) {
    throw fail(
      'That meme is not in the runoff.',
      400,
      'invalid_runoff_candidate'
    );
  }
  if (candidate.authorId === user.userId) {
    throw fail(
      'You cannot vote for your own meme in a runoff.',
      403,
      'runoff_self_vote'
    );
  }

  let first: number;
  try {
    first = await redis.hSetNX(
      keys.caseRunoffVotes(dateKey),
      `${runoff.stage}:${user.userId}`,
      captionId
    );
  } catch {
    throw fail(
      'The runoff vote could not be recorded.',
      502,
      'runoff_vote_failed'
    );
  }
  if (first === 0) {
    throw fail(
      'You already voted in this runoff round.',
      409,
      'runoff_already_voted'
    );
  }

  return { status: 'ok', stage: runoff.stage, endsAt: runoff.endsAt };
}