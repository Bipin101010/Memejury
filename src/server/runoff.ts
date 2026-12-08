import { redis } from '@devvit/web/server';
import type { RankedEntry } from '../shared/scoring';
import type { CaptionEntry } from '../shared/types';
import { keys } from './keys';
import type { CaseMeta } from './types';

export const RUNOFF_MINUTES = [30, 15, 1] as const;
const MINUTE_MS = 60_000;

export type RunoffState = {
  stage: number;
  startedAt: number;
  endsAt: number;
  candidates: string[];
};

export type RunoffTally = {
  counts: Record<string, number>;
  winnerId?: string;
  tie: boolean;
  total: number;
};

export function readRunoff(meta: CaseMeta): RunoffState | undefined {
  const stage = meta.runoffStage;
  const endsAt = meta.runoffEndsAt;
  if (stage === undefined || endsAt === undefined) {
    return undefined;
  }
  if (!Number.isInteger(stage) || stage < 1 || stage > RUNOFF_MINUTES.length) {
    return undefined;
  }
  const duration = RUNOFF_MINUTES[stage - 1];
  if (duration === undefined) {
    return undefined;
  }
  const candidates = meta.runoffCandidates;
  if (candidates === undefined || candidates.length < 2) {
    return undefined;
  }
  const startedAt = meta.runoffStartedAt ?? endsAt - duration * MINUTE_MS;
  return { stage, startedAt, endsAt, candidates };
}

export async function saveRunoff(
  dateKey: string,
  state: RunoffState
): Promise<void> {
  try {
    await redis.hSet(keys.caseMeta(dateKey), {
      runoffStage: String(state.stage),
      runoffStartedAt: String(state.startedAt),
      runoffEndsAt: String(state.endsAt),
      runoffCandidates: JSON.stringify(state.candidates),
    });
  } catch {
    // The pending verdict can still be shown; the next tick restarts the runoff.
  }
}

export async function clearRunoff(dateKey: string): Promise<void> {
  try {
    await redis.hDel(keys.caseMeta(dateKey), [
      'runoffStage',
      'runoffStartedAt',
      'runoffEndsAt',
      'runoffCandidates',
    ]);
  } catch {
    // A stale runoff field is harmless once the final verdict is stored.
  }
}

export function primaryScore(entry: CaptionEntry): number {
  return entry.netScore ?? entry.votes;
}

export function getRunoffCandidates(
  ranked: readonly RankedEntry[]
): CaptionEntry[] {
  const top = ranked[0];
  if (top === undefined) {
    return [];
  }
  const topPrimary = primaryScore(top.entry);
  const candidates: CaptionEntry[] = [];
  for (const row of ranked) {
    if (primaryScore(row.entry) === topPrimary) {
      candidates.push(row.entry);
    }
  }
  return candidates.length >= 2 ? candidates : [];
}

function compareTiebreak(a: CaptionEntry, b: CaptionEntry): number {
  const aLosses = Math.max(0, Math.trunc(a.losses ?? 0));
  const bLosses = Math.max(0, Math.trunc(b.losses ?? 0));
  if (aLosses !== bLosses) {
    return aLosses - bLosses;
  }
  const aWins = Math.max(0, Math.trunc(a.wins ?? a.votes));
  const bWins = Math.max(0, Math.trunc(b.wins ?? b.votes));
  if (aWins !== bWins) {
    return bWins - aWins;
  }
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
}

export function pickTiebreakWinner(
  candidates: readonly CaptionEntry[]
): CaptionEntry | undefined {
  let best: CaptionEntry | undefined;
  for (const candidate of candidates) {
    if (best === undefined || compareTiebreak(candidate, best) < 0) {
      best = candidate;
    }
  }
  return best;
}

export async function tallyRunoffStage(
  dateKey: string,
  stage: number,
  candidates: readonly string[]
): Promise<RunoffTally> {
  const counts: Record<string, number> = {};
  for (const id of candidates) {
    counts[id] = 0;
  }

  let stored: Record<string, string>;
  try {
    stored = await redis.hGetAll(keys.caseRunoffVotes(dateKey));
  } catch {
    stored = {};
  }

  const prefix = `${stage}:`;
  let total = 0;
  for (const [field, value] of Object.entries(stored)) {
    if (!field.startsWith(prefix)) {
      continue;
    }
    if (!candidates.includes(value)) {
      continue;
    }
    counts[value] = (counts[value] ?? 0) + 1;
    total += 1;
  }

  let max = 0;
  for (const id of candidates) {
    const count = counts[id] ?? 0;
    if (count > max) {
      max = count;
    }
  }
  const leaders = candidates.filter((id) => (counts[id] ?? 0) === max);
  if (leaders.length === 1 && max > 0) {
    const winnerId = leaders[0];
    if (winnerId !== undefined) {
      return { counts, winnerId, tie: false, total };
    }
  }
  return { counts, tie: true, total };
}