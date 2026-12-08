import {
  AURA_LAST_PLACE,
  AURA_PER_VOTE,
  AURA_PLACEMENT,
  CAPTION_ALL_CAPS_MAX_RATIO,
  CAPTION_ALL_CAPS_MIN_LENGTH,
  CAPTION_MAX_LENGTH,
  CAPTION_MAX_REPEATED_RUN,
  CAPTION_MIN_LENGTH,
  IMAGE_MAX_BYTES,
  LEVEL_THRESHOLDS,
  LOSSES_PER_CANCELLED_WIN,
  VOTE_RECEIVED_POINTS,
  WIN_POINTS,
} from './constants.ts';
import type { CaptionEntry, Reaction } from './types.ts';

export function fnv1a(str: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < str.length; index += 1) {
    hash ^= str.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const shuffled = items.slice();
  const random = mulberry32(seed);
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = shuffled[index];
    const other = shuffled[swapIndex];
    if (current !== undefined && other !== undefined) {
      shuffled[index] = other;
      shuffled[swapIndex] = current;
    }
  }
  return shuffled;
}

export type FeedHotScoreInput = {
  wins: number;
  losses: number;
  createdAt: number;
  now: number;
};

export function feedHotScore(input: FeedHotScoreInput): number {
  const net = input.wins - 0.5 * input.losses;
  const ageHours = Math.max(0, (input.now - input.createdAt) / 3_600_000);
  const freshness = 1 / Math.pow(ageHours + 2, 0.6);
  return net * freshness;
}

export function toggleReaction(
  current: Reaction | undefined,
  clicked: Reaction
): Reaction | undefined {
  return current === clicked ? undefined : clicked;
}

export type LevelInfo = {
  level: number;
  title: string;
  xpIntoLevel: number;
  xpForNext: number;
  progress: number;
};

export function levelForXp(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  const fallback = LEVEL_THRESHOLDS[0];
  if (!fallback) {
    return {
      level: 1,
      title: 'Lurker in the Gallery',
      xpIntoLevel: safeXp,
      xpForNext: 0,
      progress: 1,
    };
  }
  let currentIndex = 0;
  for (let index = 0; index < LEVEL_THRESHOLDS.length; index += 1) {
    const threshold = LEVEL_THRESHOLDS[index];
    if (threshold && safeXp >= threshold.minXp) {
      currentIndex = index;
    }
  }
  const current = LEVEL_THRESHOLDS[currentIndex] ?? fallback;
  const next = LEVEL_THRESHOLDS[currentIndex + 1];
  const xpIntoLevel = safeXp - current.minXp;
  if (!next) {
    return {
      level: current.level,
      title: current.title,
      xpIntoLevel,
      xpForNext: 0,
      progress: 1,
    };
  }
  const xpForNext = next.minXp - current.minXp;
  const progress = xpForNext === 0 ? 1 : Math.min(1, xpIntoLevel / xpForNext);
  return {
    level: current.level,
    title: current.title,
    xpIntoLevel,
    xpForNext,
    progress,
  };
}

export type CaptionPointsInput = {
  votes: number;
  placement?: number;
};

export function captionPoints(input: CaptionPointsInput): number {
  const votes = Math.max(0, Math.floor(input.votes));
  const placement = input.placement;
  let placementPoints = 0;
  if (
    placement !== undefined &&
    Number.isInteger(placement) &&
    placement >= 1 &&
    placement <= WIN_POINTS.length
  ) {
    placementPoints = WIN_POINTS[placement - 1] ?? 0;
  }
  return votes * VOTE_RECEIVED_POINTS + placementPoints;
}

export function dailyScore(votes: number): number {
  return Math.max(0, Math.floor(votes));
}

export function weightedNetScore(wins: number, losses: number): number {
  return wins - Math.floor(losses / LOSSES_PER_CANCELLED_WIN);
}

export type AuraResultInput = {
  votes: number;
  rank: number;
  playerCount: number;
};

export function auraForResult(input: AuraResultInput): number {
  const placementAura =
    input.rank >= 1 && input.rank <= AURA_PLACEMENT.length
      ? (AURA_PLACEMENT[input.rank - 1] ?? 0)
      : 0;
  const lastPlaceAura =
    input.rank === input.playerCount && input.playerCount >= 3
      ? AURA_LAST_PLACE
      : 0;
  return input.votes * AURA_PER_VOTE + placementAura + lastPlaceAura;
}

export type VerdictCandidate = {
  votes: number;
  wins?: number;
  netScore?: number;
  createdAt: number;
  id: string;
};

export function compareVerdictCandidates(
  a: VerdictCandidate,
  b: VerdictCandidate
): number {
  const aPrimary = a.netScore ?? a.votes;
  const bPrimary = b.netScore ?? b.votes;
  if (aPrimary !== bPrimary) {
    return bPrimary - aPrimary;
  }
  const aWins = a.wins ?? a.votes;
  const bWins = b.wins ?? b.votes;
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

export type LeaderboardCompareRow = {
  score: number;
  wins: number;
  firstParticipation?: number;
  username: string;
};

export function compareLeaderboardRows(
  a: LeaderboardCompareRow,
  b: LeaderboardCompareRow
): number {
  if (a.score !== b.score) {
    return b.score - a.score;
  }
  if (a.wins !== b.wins) {
    return b.wins - a.wins;
  }
  const aFirst = a.firstParticipation ?? Number.POSITIVE_INFINITY;
  const bFirst = b.firstParticipation ?? Number.POSITIVE_INFINITY;
  if (aFirst !== bFirst) {
    return aFirst - bFirst;
  }
  const aName = a.username.toLowerCase();
  const bName = b.username.toLowerCase();
  if (aName < bName) {
    return -1;
  }
  if (aName > bName) {
    return 1;
  }
  return 0;
}

export type RankedEntry = {
  entry: CaptionEntry;
  rank: number;
};

export type DailyRankResult = {
  ranked: RankedEntry[];
  champion?: CaptionEntry;
  galleryFavorite?: CaptionEntry;
  totalVotes: number;
  tieBreakNote?: string;
};

export function computeDailyRank(
  entries: readonly CaptionEntry[]
): DailyRankResult {
  const active = entries.filter((entry) => entry.removed !== true);
  const eligible = active
    .filter((entry) => !entry.isClerk)
    .slice()
    .sort(compareVerdictCandidates);
  const ranked = eligible.map((entry, index) => ({
    entry,
    rank: index + 1,
  }));
  const allSorted = active.slice().sort(compareVerdictCandidates);
  const champion = ranked[0]?.entry;
  const galleryFavorite = allSorted[0];
  const totalVotes = active.reduce(
    (sum, entry) => sum + Math.max(0, Math.floor(entry.votes)),
    0
  );
  const first = ranked[0];
  const second = ranked[1];
  const firstPrimary =
    first === undefined
      ? undefined
      : (first.entry.netScore ?? first.entry.votes);
  const secondPrimary =
    second === undefined
      ? undefined
      : (second.entry.netScore ?? second.entry.votes);
  const hasVoteTie =
    firstPrimary !== undefined &&
    secondPrimary !== undefined &&
    firstPrimary === secondPrimary;

  const result: DailyRankResult = { ranked, totalVotes };
  if (champion) {
    result.champion = champion;
  }
  if (galleryFavorite) {
    result.galleryFavorite = galleryFavorite;
  }
  if (hasVoteTie) {
    result.tieBreakNote =
      'Tie on weighted score; runoff applies at the verdict.';
  }
  return result;
}

export type AchievementProgress = {
  submissions: number;
  wins: number;
  votesReceived: number;
  streak: number;
  battleWins: number;
  isFirstWin?: boolean;
  isChampion?: boolean;
};

export function achievementIdsFor(progress: AchievementProgress): string[] {
  const ids: string[] = [];
  if (progress.submissions >= 1) {
    ids.push('first_submission');
  }
  if (progress.submissions >= 5) {
    ids.push('five_submissions');
  }
  if (progress.submissions >= 25) {
    ids.push('dedicated_submitter');
  }
  if (progress.wins >= 1 || progress.isFirstWin === true) {
    ids.push('first_win');
  }
  if (progress.wins >= 10) {
    ids.push('ten_wins');
  }
  if (progress.votesReceived >= 50) {
    ids.push('fifty_votes');
  }
  if (progress.votesReceived >= 250) {
    ids.push('votes_magnet');
  }
  if (progress.streak >= 3) {
    ids.push('three_day_streak');
  }
  if (progress.streak >= 7) {
    ids.push('seven_day_streak');
  }
  if (progress.battleWins >= 1) {
    ids.push('battle_rookie');
  }
  if (progress.battleWins >= 25) {
    ids.push('battle_champion');
  }
  if (progress.isChampion === true) {
    ids.push('champion');
  }
  return ids;
}

export type SanitizeResult = {
  ok: boolean;
  text: string;
  error?: string;
};

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (
      code <= 8 ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      code === 127
    ) {
      return true;
    }
  }
  return false;
}
const URL_PATTERN = /(?:https?:\/\/|www\.)/i;
const HTML_TAG_PATTERN = /<\/?[a-z][^>]*>/i;
const DISCORD_PATTERN =
  /\b(?:discord\.gg|discord(?:app)?\.com\/invite|dsc\.gg)\b/i;
const UNICODE_SINGLE_QUOTES = /[\u2018\u2019\u201A\u201B\u2032\u2035\u02BC]/g;
const UNICODE_DOUBLE_QUOTES = /[\u201C\u201D\u201E\u201F\u2033\u2036]/g;
const ABUSE_PATTERN =
  /\b(?:kys|kill\s+yourself|retard(?:ed)?|faggot|tranny|nigger|nigga|kike|spic|chink)\b/iu;

export function sanitizeCaptionText(text: string): SanitizeResult {
  if (typeof text !== 'string') {
    return { ok: false, text: '', error: 'Caption must be text.' };
  }
  const lineNormalized = text.replace(/\r\n?/g, '\n');
  if (hasControlCharacter(lineNormalized)) {
    return {
      ok: false,
      text: lineNormalized,
      error: 'Caption contains unsupported control characters.',
    };
  }
  const normalized = lineNormalized
    .normalize('NFC')
    .replace(UNICODE_SINGLE_QUOTES, "'")
    .replace(UNICODE_DOUBLE_QUOTES, '"')
    .replace(/\s+/g, ' ')
    .trim();

  if (normalized.length < CAPTION_MIN_LENGTH) {
    return {
      ok: false,
      text: normalized,
      error: `Caption must be at least ${CAPTION_MIN_LENGTH} characters.`,
    };
  }
  if (normalized.length > CAPTION_MAX_LENGTH) {
    return {
      ok: false,
      text: normalized,
      error: `Caption must be ${CAPTION_MAX_LENGTH} characters or fewer.`,
    };
  }
  if (URL_PATTERN.test(normalized)) {
    return {
      ok: false,
      text: normalized,
      error: 'Links are not allowed in captions.',
    };
  }
  if (HTML_TAG_PATTERN.test(normalized)) {
    return {
      ok: false,
      text: normalized,
      error: 'HTML is not allowed in captions.',
    };
  }
  if (DISCORD_PATTERN.test(normalized)) {
    return {
      ok: false,
      text: normalized,
      error: 'Discord invites are not allowed in captions.',
    };
  }
  const repeatedPattern = new RegExp(
    `(.)\\1{${CAPTION_MAX_REPEATED_RUN},}`,
    'u'
  );
  if (repeatedPattern.test(normalized)) {
    return {
      ok: false,
      text: normalized,
      error: 'Caption has too many repeated characters.',
    };
  }
  const letters = normalized.match(/[A-Za-z]/g);
  if (letters && letters.length >= CAPTION_ALL_CAPS_MIN_LENGTH) {
    const upper = normalized.match(/[A-Z]/g)?.length ?? 0;
    if (upper / letters.length > CAPTION_ALL_CAPS_MAX_RATIO) {
      return {
        ok: false,
        text: normalized,
        error: 'Caption is too shouty. Try mixing in lowercase.',
      };
    }
  }
  if (ABUSE_PATTERN.test(normalized)) {
    return {
      ok: false,
      text: normalized,
      error: 'Caption contains abusive language.',
    };
  }
  return { ok: true, text: normalized };
}

export type ImageUrlValidation = {
  ok: boolean;
  url?: string;
};

export function validateImageUrl(url: string): ImageUrlValidation {
  const trimmed = url.trim();
  if (trimmed.length === 0) {
    return { ok: false };
  }
  if (trimmed.startsWith('/exhibits/')) {
    if (/\s/.test(trimmed) || trimmed.includes('..')) {
      return { ok: false };
    }
    return { ok: true, url: trimmed };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false };
  }
  const host = parsed.hostname.toLowerCase();
  const isRedditImageHost =
    host.endsWith('.redd.it') || host.endsWith('.redditmedia.com');
  if (!isRedditImageHost) {
    return { ok: false };
  }
  return { ok: true, url: parsed.toString() };
}

export type ImageDataValidation = {
  ok: boolean;
  mime?: string;
  bytes?: number;
  tooLarge?: boolean;
};

const DATA_URL_PATTERN =
  /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i;

export function isImageByteSizeAllowed(bytes: number): boolean {
  return Number.isFinite(bytes) && bytes > 0 && bytes <= IMAGE_MAX_BYTES;
}

export function validateImageDataUrl(dataUrl: string): ImageDataValidation {
  const match = DATA_URL_PATTERN.exec(dataUrl.trim());
  if (!match) {
    return { ok: false };
  }
  const mimeText = match[1];
  const payload = match[2];
  if (!mimeText || !payload) {
    return { ok: false };
  }
  const mime = mimeText.toLowerCase();
  const compact = payload.replace(/\s+/g, '');
  if (compact.length === 0) {
    return { ok: false };
  }
  const paddingNeeded = (4 - (compact.length % 4)) % 4;
  const padded = compact + '='.repeat(paddingNeeded);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(padded)) {
    return { ok: false };
  }
  const padding = padded.endsWith('==') ? 2 : padded.endsWith('=') ? 1 : 0;
  const bytes = (padded.length * 3) / 4 - padding;
  if (!isImageByteSizeAllowed(bytes)) {
    if (Number.isFinite(bytes) && bytes > IMAGE_MAX_BYTES) {
      return { ok: false, mime, bytes, tooLarge: true };
    }
    return { ok: false };
  }
  return { ok: true, mime, bytes };
}