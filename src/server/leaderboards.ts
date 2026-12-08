import { redis } from '@devvit/web/server';
import {
  currentSession,
  isoWeekKey,
  parseSessionId,
  previousSessionId,
  sessionDateKey,
} from '../shared/phases';
import { compareLeaderboardRows } from '../shared/scoring';
import type {
  AchievementView,
  LeaderboardResponse,
  LeaderboardRow,
  VerdictView,
} from '../shared/types';
import { keys, type LeaderboardBoard } from './keys';
import { getAchievements, getPlayerProfile } from './players';
import { getVerdict } from './verdict';

const CACHE_TTL_MS = 8_000;
const TOP_ROWS_LIMIT = 20;

type LeaderboardCache = {
  rows: LeaderboardRow[];
  totalPlayers: number;
  updatedAt: number;
};

type ComputedRow = {
  userId: string;
  username: string;
  score: number;
  wins: number;
  streak: number;
  aura: number;
  firstParticipation: number;
};

type ScoreEntry = {
  member: string;
  score: number;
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

function readNumber(
  record: Record<string, unknown>,
  field: string,
  fallback: number
): number {
  const value = record[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function toNonNegativeInteger(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.trunc(value));
}

function parseCachedRow(value: unknown): LeaderboardRow | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const userId = readString(value, 'userId', '');
  if (userId.length === 0) {
    return undefined;
  }
  const rank = Math.trunc(readNumber(value, 'rank', 0));
  if (rank <= 0) {
    return undefined;
  }
  return {
    rank,
    userId,
    username: readString(value, 'username', ''),
    score: Math.trunc(readNumber(value, 'score', 0)),
    wins: Math.trunc(readNumber(value, 'wins', 0)),
    streak: Math.trunc(readNumber(value, 'streak', 0)),
    aura: readNumber(value, 'aura', 0),
  };
}

function parseCache(raw: string | undefined): LeaderboardCache | undefined {
  const value = readJson(raw);
  if (!isRecord(value)) {
    return undefined;
  }
  const rowsRaw = value.rows;
  if (!Array.isArray(rowsRaw)) {
    return undefined;
  }
  const rows: LeaderboardRow[] = [];
  for (const item of rowsRaw) {
    const row = parseCachedRow(item);
    if (row !== undefined) {
      rows.push(row);
    }
  }
  return {
    rows,
    totalPlayers: Math.max(
      0,
      Math.trunc(readNumber(value, 'totalPlayers', rows.length))
    ),
    updatedAt: readNumber(value, 'updatedAt', 0),
  };
}

async function readCache(
  cacheKey: string
): Promise<LeaderboardCache | undefined> {
  try {
    return parseCache(await redis.get(cacheKey));
  } catch {
    return undefined;
  }
}

async function writeCache(
  cacheKey: string,
  rows: LeaderboardRow[],
  now: number
): Promise<void> {
  const cache: LeaderboardCache = {
    rows,
    totalPlayers: rows.length,
    updatedAt: now,
  };
  try {
    await redis.set(cacheKey, JSON.stringify(cache), {
      expiration: new Date(now + CACHE_TTL_MS),
    });
  } catch {
    return;
  }
}

async function readScoreEntries(key: string): Promise<ScoreEntry[]> {
  try {
    return await redis.zRange(key, 0, -1, { by: 'rank' });
  } catch {
    return [];
  }
}

async function computeBaseRows(key: string): Promise<LeaderboardRow[]> {
  const entries = await readScoreEntries(key);
  const profiles = await Promise.all(
    entries.map((entry) => getPlayerProfile(entry.member))
  );
  const computed: ComputedRow[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const profile = profiles[index];
    if (entry === undefined || profile === undefined) {
      continue;
    }
    computed.push({
      userId: entry.member,
      username: profile.username.length > 0 ? profile.username : 'anonymous',
      score: Number.isFinite(entry.score) ? Math.trunc(entry.score) : 0,
      wins: toNonNegativeInteger(profile.wins),
      streak: toNonNegativeInteger(profile.streak),
      aura: profile.aura ?? 0,
      firstParticipation: profile.createdAt,
    });
  }
  computed.sort(compareLeaderboardRows);
  return computed.map((row, index) => ({
    rank: index + 1,
    userId: row.userId,
    username: row.username,
    score: row.score,
    wins: row.wins,
    streak: row.streak,
    aura: row.aura,
  }));
}

async function readDailyVerdictStatus(
  dateKey: string,
  now: number
): Promise<VerdictView['status'] | undefined> {
  try {
    const verdict = await getVerdict(dateKey, now);
    return verdict.status;
  } catch {
    return undefined;
  }
}

async function getAchievementBadge(
  userId: string
): Promise<string | undefined> {
  let achievements: AchievementView[];
  try {
    achievements = await getAchievements(userId);
  } catch {
    return undefined;
  }
  const first = achievements.find(
    (achievement) => achievement.unlockedAt !== undefined
  );
  return first === undefined ? undefined : `${first.icon} ${first.name}`;
}

function toResponseRow(
  base: LeaderboardRow,
  viewerId: string | undefined,
  badges: Map<string, string | undefined>
): LeaderboardRow {
  const row: LeaderboardRow = {
    rank: base.rank,
    userId: base.userId,
    username: base.username,
    score: base.score,
    wins: base.wins,
    streak: base.streak,
    aura: base.aura ?? 0,
  };
  const badge = badges.get(base.userId);
  if (badge !== undefined) {
    row.achievement = badge;
  }
  if (viewerId !== undefined && base.userId === viewerId) {
    row.isYou = true;
  }
  return row;
}

export async function getLeaderboard(
  board: LeaderboardBoard,
  viewerId: string | undefined,
  now: number
): Promise<LeaderboardResponse> {
  const current = currentSession(now);
  let boardKey: string;
  let label: string;
  let pending = false;

  if (board === 'daily') {
    const sessionId = previousSessionId(current.sessionId);
    const parsed = parseSessionId(sessionId);
    const date = sessionDateKey(sessionId);
    boardKey = keys.lbDaily(sessionId);
    label = `Daily ${date}${parsed !== undefined ? ` ${parsed.session}` : ''}`;
    const status = await readDailyVerdictStatus(sessionId, now);
    if (status === 'pending' || status === undefined) {
      pending = true;
      return {
        board,
        label,
        rows: [],
        you: null,
        updatedAt: now,
        pending,
        totalPlayers: 0,
      };
    }
  } else if (board === 'weekly') {
    const week = isoWeekKey(sessionDateKey(current.sessionId));
    boardKey = keys.lbWeekly(week);
    label = `Weekly ${week}`;
  } else {
    boardKey = keys.lbAll();
    label = 'All-time';
  }

  const cacheKey = keys.cacheLb(board, label);
  let baseRows: LeaderboardRow[];
  let totalPlayers: number;
  const cached = await readCache(cacheKey);
  if (cached !== undefined) {
    baseRows = cached.rows;
    totalPlayers = cached.totalPlayers;
  } else {
    baseRows = await computeBaseRows(boardKey);
    totalPlayers = baseRows.length;
    await writeCache(cacheKey, baseRows, now);
  }

  const viewerIndex =
    viewerId === undefined
      ? -1
      : baseRows.findIndex((row) => row.userId === viewerId);
  const viewerRow = viewerIndex >= 0 ? baseRows[viewerIndex] : undefined;
  const topBaseRows = baseRows.slice(0, TOP_ROWS_LIMIT);

  const badgeTargets = new Set<string>();
  for (const row of topBaseRows) {
    badgeTargets.add(row.userId);
  }
  if (viewerRow !== undefined) {
    badgeTargets.add(viewerRow.userId);
  }

  const badges = new Map<string, string | undefined>();
  await Promise.all(
    [...badgeTargets].map(async (userId) => {
      badges.set(userId, await getAchievementBadge(userId));
    })
  );

  const rows = topBaseRows.map((row) =>
    toResponseRow(row, viewerId, badges)
  );
  const you =
    viewerRow === undefined
      ? null
      : toResponseRow(viewerRow, viewerId, badges);

  return {
    board,
    label,
    rows,
    you,
    updatedAt: now,
    pending,
    totalPlayers,
  };
}

export async function ensureDailyVerdict(now: number): Promise<void> {
  const sessionId = previousSessionId(currentSession(now).sessionId);
  try {
    await getVerdict(sessionId, now);
  } catch {
    return;
  }
}
