import { redis } from '@devvit/web/server';
import { ACHIEVEMENT_CATALOG } from '../shared/constants';
import {
  isoWeekKey,
  nextDateKey,
  nextSessionId,
  parseSessionId,
  sessionDateKey,
  utcDateKey,
} from '../shared/phases';
import {
  achievementIdsFor,
  levelForXp,
  type AchievementProgress,
} from '../shared/scoring';
import type { AchievementView, PlayerView } from '../shared/types';
import { keys } from './keys';
import type { AwardSpec, CaseHistoryEntry, PlayerProfile } from './types';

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

function parsePlayerProfile(raw: string | undefined): PlayerProfile | undefined {
  const value = readJson(raw);
  if (!isRecord(value)) {
    return undefined;
  }
  const userId = readString(value, 'userId', '');
  if (userId.length === 0) {
    return undefined;
  }
  const profile: PlayerProfile = {
    userId,
    username: readString(value, 'username', ''),
    xp: readNumber(value, 'xp', 0),
    aura: readNumber(value, 'aura', 0),
    wins: readNumber(value, 'wins', 0),
    submissions: readNumber(value, 'submissions', 0),
    votesReceived: readNumber(value, 'votesReceived', 0),
    daysPlayed: readNumber(value, 'daysPlayed', 0),
    streak: readNumber(value, 'streak', 0),
    lastPlayedDate: readString(value, 'lastPlayedDate', ''),
    battleWins: readNumber(value, 'battleWins', 0),
    createdAt: readNumber(value, 'createdAt', Date.now()),
    updatedAt: readNumber(value, 'updatedAt', Date.now()),
  };
  const bestRank = readOptionalNumber(value, 'bestRank');
  if (bestRank !== undefined) {
    profile.bestRank = bestRank;
  }
  return profile;
}

function parseCaseHistoryEntry(raw: string): CaseHistoryEntry | undefined {
  const value = readJson(raw);
  if (!isRecord(value)) {
    return undefined;
  }
  const dateKey = readString(value, 'dateKey', '');
  if (dateKey.length === 0) {
    return undefined;
  }
  const sessionId = readString(value, 'sessionId', '');
  const entry: CaseHistoryEntry = {
    dateKey,
    caseId: readString(value, 'caseId', ''),
    caseTitle: readString(value, 'caseTitle', ''),
    captionId: readString(value, 'captionId', ''),
    caption: readString(value, 'caption', ''),
    votes: readNumber(value, 'votes', 0),
    rank: readNumber(value, 'rank', 0),
    points: readNumber(value, 'points', 0),
    isChampion: readBoolean(value, 'isChampion', false),
    computedAt: readNumber(value, 'computedAt', 0),
  };
  if (sessionId.length > 0) {
    entry.sessionId = sessionId;
  }
  return entry;
}

function createProfile(
  userId: string,
  username: string,
  now: number
): PlayerProfile {
  return {
    userId,
    username,
    xp: 0,
    aura: 0,
    wins: 0,
    submissions: 0,
    votesReceived: 0,
    daysPlayed: 0,
    streak: 0,
    lastPlayedDate: '',
    battleWins: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export async function getPlayerProfile(
  userId: string
): Promise<PlayerProfile | undefined> {
  try {
    const raw = await redis.get(keys.player(userId));
    return parsePlayerProfile(raw);
  } catch {
    return undefined;
  }
}

export async function savePlayer(profile: PlayerProfile): Promise<void> {
  try {
    await redis.set(keys.player(profile.userId), JSON.stringify(profile));
  } catch {
    // Profile persistence is best-effort; callers still receive a usable view.
  }
}

export async function getOrCreatePlayer(
  userId: string,
  username: string
): Promise<PlayerProfile> {
  const existing = await getPlayerProfile(userId);
  if (existing !== undefined) {
    if (username.length > 0 && existing.username !== username) {
      existing.username = username;
      existing.updatedAt = Date.now();
      await savePlayer(existing);
    }
    return existing;
  }

  const now = Date.now();
  const fresh = createProfile(userId, username, now);
  try {
    await redis.set(keys.player(userId), JSON.stringify(fresh), { nx: true });
  } catch {
    return fresh;
  }

  const stored = await getPlayerProfile(userId);
  return stored ?? fresh;
}

export async function getPlayerView(
  userId: string,
  username?: string
): Promise<PlayerView> {
  let profile = await getPlayerProfile(userId);
  if (profile === undefined) {
    profile =
      username !== undefined
        ? await getOrCreatePlayer(userId, username)
        : createProfile(userId, 'anonymous', Date.now());
  }

  const level = levelForXp(profile.xp);
  const achievements = await getAchievements(userId);
  const view: PlayerView = {
    userId: profile.userId,
    username:
      profile.username.length > 0 ? profile.username : (username ?? 'anonymous'),
    xp: profile.xp,
    aura: profile.aura,
    level: level.level,
    levelTitle: level.title,
    levelProgress: level.progress,
    xpIntoLevel: level.xpIntoLevel,
    xpForNext: level.xpForNext,
    wins: profile.wins,
    submissions: profile.submissions,
    votesReceived: profile.votesReceived,
    daysPlayed: profile.daysPlayed,
    streak: profile.streak,
    achievements,
  };
  if (profile.bestRank !== undefined) {
    view.bestRank = profile.bestRank;
  }
  return view;
}

export async function applyAward(
  userId: string,
  username: string,
  awardKey: string,
  spec: AwardSpec
): Promise<boolean> {
  try {
    const first = await redis.hSetNX(
      keys.awards(userId),
      awardKey,
      String(Date.now())
    );
    if (first === 0) {
      return false;
    }
  } catch {
    return false;
  }

  const profile = await getOrCreatePlayer(userId, username);
  profile.xp += Math.max(0, spec.points);
  profile.aura += spec.aura ?? 0;
  profile.submissions += Math.max(0, spec.submissions ?? 0);
  profile.wins += Math.max(0, spec.wins ?? 0);
  profile.votesReceived += Math.max(0, spec.votesReceived ?? 0);
  profile.daysPlayed += Math.max(0, spec.daysPlayed ?? 0);
  profile.battleWins += Math.max(0, spec.battleWins ?? 0);
  if (spec.streak !== undefined) {
    profile.streak = Math.max(0, spec.streak);
  }
  if (spec.bestRank !== undefined && spec.bestRank > 0) {
    if (profile.bestRank === undefined || spec.bestRank < profile.bestRank) {
      profile.bestRank = spec.bestRank;
    }
  }
  profile.updatedAt = Date.now();

  if (spec.points !== 0) {
    const week =
      spec.weeklyWeek.length > 0
        ? spec.weeklyWeek
        : isoWeekKey(utcDateKey(Date.now()));
    try {
      await redis.zIncrBy(keys.lbWeekly(week), userId, spec.points);
    } catch {
      // Leaderboard updates are best-effort while the profile remains accurate.
    }
    try {
      await redis.zIncrBy(keys.lbAll(), userId, spec.points);
    } catch {
      // Leaderboard updates are best-effort while the profile remains accurate.
    }
  }

  if (spec.daily !== undefined) {
    try {
      await redis.zAdd(keys.lbDaily(spec.daily.dateKey), {
        score: Math.max(0, spec.daily.votes),
        member: userId,
      });
    } catch {
      // Daily leaderboard updates are best-effort.
    }
  }

  await savePlayer(profile);
  return true;
}

export async function recordParticipation(
  userId: string,
  username: string,
  sessionId: string
): Promise<{ daysPlayed: number; streak: number }> {
  let isNew: boolean;
  try {
    isNew = (await redis.hSetNX(keys.played(userId), sessionId, '1')) === 1;
  } catch {
    const profile = await getOrCreatePlayer(userId, username);
    return { daysPlayed: profile.daysPlayed, streak: profile.streak };
  }

  const profile = await getOrCreatePlayer(userId, username);
  if (!isNew) {
    return { daysPlayed: profile.daysPlayed, streak: profile.streak };
  }

  if (profile.lastPlayedDate === sessionId) {
    return { daysPlayed: profile.daysPlayed, streak: profile.streak };
  }

  let nextStreak = 1;
  if (profile.lastPlayedDate.length > 0) {
    try {
      if (parseSessionId(profile.lastPlayedDate) !== undefined) {
        if (nextSessionId(profile.lastPlayedDate) === sessionId) {
          nextStreak = profile.streak + 1;
        }
      } else if (
        nextDateKey(profile.lastPlayedDate) === sessionDateKey(sessionId)
      ) {
        nextStreak = profile.streak + 1;
      }
    } catch {
      nextStreak = 1;
    }
  }

  profile.daysPlayed += 1;
  profile.streak = nextStreak;
  profile.lastPlayedDate = sessionId;
  profile.updatedAt = Date.now();
  await savePlayer(profile);
  return { daysPlayed: profile.daysPlayed, streak: profile.streak };
}

export async function unlockAchievements(
  userId: string,
  progress: AchievementProgress
): Promise<string[]> {
  const ids = achievementIdsFor(progress);
  const unlocked: string[] = [];
  const now = Date.now();
  for (const id of ids) {
    try {
      const first = await redis.hSetNX(
        keys.achievements(userId),
        id,
        String(now)
      );
      if (first === 1) {
        unlocked.push(id);
      }
    } catch {
      // Skip an achievement that cannot be persisted; the rest still apply.
    }
  }
  return unlocked;
}

export async function getAchievements(
  userId: string
): Promise<AchievementView[]> {
  let unlocked: Record<string, string> = {};
  try {
    unlocked = await redis.hGetAll(keys.achievements(userId));
  } catch {
    unlocked = {};
  }
  return ACHIEVEMENT_CATALOG.map((definition) => {
    const view: AchievementView = {
      id: definition.id,
      name: definition.name,
      description: definition.description,
      icon: definition.icon,
    };
    const raw = unlocked[definition.id];
    if (raw !== undefined) {
      const timestamp = Number(raw);
      if (Number.isFinite(timestamp)) {
        view.unlockedAt = timestamp;
      }
    }
    return view;
  });
}

export async function addCaseHistory(
  userId: string,
  entry: CaseHistoryEntry
): Promise<void> {
  const key = keys.cases(userId);
  try {
    const historyKey = entry.sessionId ?? entry.dateKey;
    await redis.hSet(key, { [historyKey]: JSON.stringify(entry) });
    const fields = await redis.hKeys(key);
    if (fields.length <= 30) {
      return;
    }
    const sorted = fields.slice().sort();
    const excess = sorted.slice(0, sorted.length - 30);
    if (excess.length > 0) {
      await redis.hDel(key, excess);
    }
  } catch {
    // History is best-effort; a missing entry must not fail the verdict.
  }
}

export async function getCaseHistory(
  userId: string,
  limit = 30
): Promise<CaseHistoryEntry[]> {
  try {
    const stored = await redis.hGetAll(keys.cases(userId));
    const entries: CaseHistoryEntry[] = [];
    for (const raw of Object.values(stored)) {
      const entry = parseCaseHistoryEntry(raw);
      if (entry !== undefined) {
        entries.push(entry);
      }
    }
    entries.sort((a, b) =>
      (b.sessionId ?? b.dateKey).localeCompare(a.sessionId ?? a.dateKey)
    );
    return entries.slice(0, Math.max(0, Math.trunc(limit)));
  } catch {
    return [];
  }
}

export async function setBestRank(userId: string, rank: number): Promise<void> {
  if (!Number.isFinite(rank) || rank <= 0) {
    return;
  }
  const profile = await getPlayerProfile(userId);
  if (profile === undefined) {
    return;
  }
  if (profile.bestRank !== undefined && profile.bestRank <= rank) {
    return;
  }
  profile.bestRank = Math.trunc(rank);
  profile.updatedAt = Date.now();
  await savePlayer(profile);
}
