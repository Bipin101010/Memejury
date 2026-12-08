/* eslint-disable @typescript-eslint/no-floating-promises */
import test from 'node:test';
import assert from 'node:assert/strict';
import { IMAGE_MAX_BYTES, LEVEL_THRESHOLDS } from '../constants.ts';
import {
  achievementIdsFor,
  auraForResult,
  captionPoints,
  compareLeaderboardRows,
  compareVerdictCandidates,
  computeDailyRank,
  dailyScore,
  feedHotScore,
  fnv1a,
  isImageByteSizeAllowed,
  levelForXp,
  mulberry32,
  seededShuffle,
  toggleReaction,
  validateImageDataUrl,
  weightedNetScore,
} from '../scoring.ts';
import type { CaptionEntry } from '../types.ts';

test('toggleReaction adds, removes, and switches reactions', () => {
  assert.equal(toggleReaction(undefined, 'W'), 'W');
  assert.equal(toggleReaction(undefined, 'L'), 'L');
  assert.equal(toggleReaction('W', 'W'), undefined);
  assert.equal(toggleReaction('W', 'L'), 'L');
  assert.equal(toggleReaction('L', 'L'), undefined);
  assert.equal(toggleReaction('L', 'W'), 'W');
});

const HOUR_MS = 3_600_000;
const FEED_NOW = 12 * HOUR_MS;

test('feedHotScore rewards newer memes at equal engagement', () => {
  const fresh = feedHotScore({
    wins: 5,
    losses: 0,
    createdAt: FEED_NOW,
    now: FEED_NOW,
  });
  const stale = feedHotScore({
    wins: 5,
    losses: 0,
    createdAt: FEED_NOW - 6 * HOUR_MS,
    now: FEED_NOW,
  });
  assert.ok(fresh > stale);
});

test('feedHotScore rewards more W and penalizes L', () => {
  const base = feedHotScore({
    wins: 4,
    losses: 0,
    createdAt: FEED_NOW,
    now: FEED_NOW,
  });
  const moreWins = feedHotScore({
    wins: 6,
    losses: 0,
    createdAt: FEED_NOW,
    now: FEED_NOW,
  });
  const withLosses = feedHotScore({
    wins: 4,
    losses: 2,
    createdAt: FEED_NOW,
    now: FEED_NOW,
  });
  assert.ok(moreWins > base);
  assert.ok(withLosses < base);
});

test('feedHotScore returns zero with no engagement and is deterministic', () => {
  const score = feedHotScore({
    wins: 0,
    losses: 0,
    createdAt: FEED_NOW,
    now: FEED_NOW,
  });
  assert.equal(score, 0);
  const input = {
    wins: 3,
    losses: 1,
    createdAt: FEED_NOW - 2 * HOUR_MS,
    now: FEED_NOW,
  };
  assert.equal(feedHotScore(input), feedHotScore(input));
  assert.equal(Number.isFinite(feedHotScore(input)), true);
});

test('fnv1a is deterministic and distinguishes inputs', () => {
  assert.equal(fnv1a('memecourt'), fnv1a('memecourt'));
  assert.notEqual(fnv1a('memecourt'), fnv1a('meme court'));
  assert.equal(Number.isInteger(fnv1a('x')), true);
});

test('mulberry32 produces a stable sequence', () => {
  const first = mulberry32(1234);
  const second = mulberry32(1234);
  const firstValues = [first(), first(), first()];
  const secondValues = [second(), second(), second()];
  assert.deepEqual(firstValues, secondValues);
  assert.equal(firstValues.every((value) => value >= 0 && value < 1), true);
});

test('seededShuffle is deterministic, seeded, and lossless', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const first = seededShuffle(items, 42);
  const second = seededShuffle(items, 42);
  const different = seededShuffle(items, 43);
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, different);
  assert.deepEqual([...first].sort(), [...items].sort());
  assert.deepEqual(items, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
});

test('levelForXp follows thresholds and progress', () => {
  const levelTwo = LEVEL_THRESHOLDS[1];
  const levelThree = LEVEL_THRESHOLDS[2];
  const maxLevel = LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
  assert.ok(levelTwo);
  assert.ok(levelThree);
  assert.ok(maxLevel);

  const start = levelForXp(0);
  assert.equal(start.level, 1);
  assert.equal(start.progress, 0);

  const almost = levelForXp(levelTwo.minXp - 1);
  assert.equal(almost.level, 1);
  assert.equal(almost.xpForNext, levelTwo.minXp);

  const exact = levelForXp(levelTwo.minXp);
  assert.equal(exact.level, levelTwo.level);
  assert.equal(exact.xpIntoLevel, 0);
  assert.equal(exact.progress, 0);

  const middle = levelForXp(levelTwo.minXp + 50);
  assert.equal(middle.level, levelTwo.level);
  assert.equal(middle.xpIntoLevel, 50);

  const cap = levelForXp(maxLevel.minXp + 9999);
  assert.equal(cap.level, maxLevel.level);
  assert.equal(cap.xpForNext, 0);
  assert.equal(cap.progress, 1);

  const negative = levelForXp(-100);
  assert.equal(negative.level, 1);
  assert.equal(negative.xpIntoLevel, 0);
});

test('captionPoints and dailyScore are pure vote math', () => {
  assert.equal(captionPoints({ votes: 5 }), 5);
  assert.equal(captionPoints({ votes: 5, placement: 1 }), 55);
  assert.equal(captionPoints({ votes: 5, placement: 2 }), 25);
  assert.equal(captionPoints({ votes: 5, placement: 3 }), 15);
  assert.equal(captionPoints({ votes: 5, placement: 4 }), 5);
  assert.equal(captionPoints({ votes: -5, placement: 1 }), 50);
  assert.equal(dailyScore(12), 12);
  assert.equal(dailyScore(-1), 0);
  assert.equal(dailyScore(2.9), 2);
});

test('weightedNetScore cancels one win for every five losses', () => {
  assert.equal(weightedNetScore(7, 0), 7);
  assert.equal(weightedNetScore(7, 4), 7);
  assert.equal(weightedNetScore(1, 5), 0);
  assert.equal(weightedNetScore(7, 5), 6);
  assert.equal(weightedNetScore(1, 9), 0);
  assert.equal(weightedNetScore(7, 9), 6);
  assert.equal(weightedNetScore(2, 15), -1);
});

test('auraForResult rewards placement, votes, and last place', () => {
  assert.equal(auraForResult({ votes: 10, rank: 1, playerCount: 4 }), 120);
  assert.equal(auraForResult({ votes: 4, rank: 2, playerCount: 4 }), 58);
  assert.equal(auraForResult({ votes: 2, rank: 3, playerCount: 4 }), 29);
  assert.equal(auraForResult({ votes: 1, rank: 4, playerCount: 4 }), -8);
  assert.equal(auraForResult({ votes: 3, rank: 2, playerCount: 2 }), 56);
  assert.equal(auraForResult({ votes: 3, rank: 5, playerCount: 6 }), 6);
});

test('compareVerdictCandidates sorts votes desc, createdAt asc, id asc', () => {
  const entries = [
    { votes: 4, createdAt: 20, id: 'b' },
    { votes: 4, createdAt: 10, id: 'z' },
    { votes: 4, createdAt: 10, id: 'a' },
    { votes: 9, createdAt: 99, id: 'c' },
  ];
  const sorted = entries.slice().sort(compareVerdictCandidates);
  assert.deepEqual(
    sorted.map((entry) => `${entry.votes}:${entry.createdAt}:${entry.id}`),
    ['9:99:c', '4:10:a', '4:10:z', '4:20:b']
  );
});

test('compareVerdictCandidates uses net score before raw W count', () => {
  const entries = [
    { votes: 10, wins: 10, netScore: 9, createdAt: 5, id: 'a' },
    { votes: 8, wins: 8, netScore: 8, createdAt: 1, id: 'b' },
  ];
  const sorted = entries.slice().sort(compareVerdictCandidates);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ['a', 'b']
  );
});

test('compareVerdictCandidates breaks equal net score by most W', () => {
  const entries = [
    { votes: 7, wins: 7, netScore: 6, createdAt: 1, id: 'b' },
    { votes: 8, wins: 8, netScore: 6, createdAt: 20, id: 'a' },
  ];
  const sorted = entries.slice().sort(compareVerdictCandidates);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ['a', 'b']
  );
});

test('compareVerdictCandidates breaks equal net score and W by earliest submission', () => {
  const entries = [
    { votes: 5, wins: 5, netScore: 5, createdAt: 20, id: 'a' },
    { votes: 5, wins: 5, netScore: 5, createdAt: 10, id: 'b' },
  ];
  const sorted = entries.slice().sort(compareVerdictCandidates);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ['b', 'a']
  );
});

test('compareVerdictCandidates keeps old behavior without net score or W', () => {
  const entries = [
    { votes: 4, createdAt: 20, id: 'b' },
    { votes: 9, createdAt: 99, id: 'c' },
    { votes: 4, createdAt: 10, id: 'z' },
    { votes: 4, createdAt: 10, id: 'a' },
  ];
  const sorted = entries.slice().sort(compareVerdictCandidates);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ['c', 'a', 'z', 'b']
  );
});
test('compareLeaderboardRows sorts score, wins, first participation, username', () => {
  const rows = [
    { username: 'beta', score: 10, wins: 2, firstParticipation: 5 },
    { username: 'alpha', score: 10, wins: 2, firstParticipation: 5 },
    { username: 'gamma', score: 10, wins: 3, firstParticipation: 9 },
    { username: 'delta', score: 10, wins: 2, firstParticipation: 1 },
    { username: 'epsilon', score: 12, wins: 0, firstParticipation: 99 },
    { username: 'zeta', score: 10, wins: 2 },
  ];
  const sorted = rows.slice().sort(compareLeaderboardRows);
  assert.deepEqual(
    sorted.map((row) => row.username),
    ['epsilon', 'gamma', 'delta', 'alpha', 'beta', 'zeta']
  );
});

function entry(overrides: Partial<CaptionEntry> & { id: string }): CaptionEntry {
  return {
    caseId: 'case-1',
    dateKey: '2026-01-01',
    authorId: 'user-1',
    authorName: 'User One',
    isClerk: false,
    text: 'A caption',
    createdAt: 1,
    votes: 0,
    ...overrides,
  };
}

test('computeDailyRank excludes clerk and removed, and keeps a gallery favorite', () => {
  const result = computeDailyRank([
    entry({ id: 'clerk', isClerk: true, votes: 99, createdAt: 1 }),
    entry({ id: 'removed', removed: true, votes: 80, createdAt: 1 }),
    entry({ id: 'champ', votes: 10, createdAt: 20 }),
    entry({ id: 'runner', votes: 10, createdAt: 10 }),
    entry({ id: 'third', votes: 3, createdAt: 5 }),
  ]);

  assert.deepEqual(
    result.ranked.map((row) => row.entry.id),
    ['runner', 'champ', 'third']
  );
  assert.equal(result.champion?.id, 'runner');
  assert.equal(result.galleryFavorite?.id, 'clerk');
  assert.equal(result.totalVotes, 99 + 10 + 10 + 3);
  assert.equal(
    result.tieBreakNote,
    'Tie on weighted score; runoff applies at the verdict.'
  );
});

test('computeDailyRank handles an empty docket', () => {
  const result = computeDailyRank([]);
  assert.deepEqual(result.ranked, []);
  assert.equal(result.champion, undefined);
  assert.equal(result.galleryFavorite, undefined);
  assert.equal(result.totalVotes, 0);
});

test('achievementIdsFor returns eligible achievements', () => {
  assert.deepEqual(achievementIdsFor({
    submissions: 0,
    wins: 0,
    votesReceived: 0,
    streak: 0,
    battleWins: 0,
  }), []);
  assert.deepEqual(achievementIdsFor({
    submissions: 25,
    wins: 10,
    votesReceived: 250,
    streak: 7,
    battleWins: 25,
    isChampion: true,
  }), [
    'first_submission',
    'five_submissions',
    'dedicated_submitter',
    'first_win',
    'ten_wins',
    'fifty_votes',
    'votes_magnet',
    'three_day_streak',
    'seven_day_streak',
    'battle_rookie',
    'battle_champion',
    'champion',
  ]);
});
test('image data URL accepts a valid PNG and enforces the 20 MB threshold', () => {
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const valid = validateImageDataUrl(png);
  assert.equal(valid.ok, true);
  assert.equal(valid.mime, 'image/png');
  assert.ok((valid.bytes ?? 0) > 0);
  assert.ok((valid.bytes ?? 0) <= IMAGE_MAX_BYTES);
  assert.equal(IMAGE_MAX_BYTES, 20 * 1024 * 1024);

  assert.equal(validateImageDataUrl('data:text/plain;base64,aGVsbG8=').ok, false);
  assert.equal(validateImageDataUrl('data:image/png;base64,').ok, false);
  assert.equal(validateImageDataUrl('not-a-data-url').ok, false);

  assert.equal(isImageByteSizeAllowed(1), true);
  assert.equal(isImageByteSizeAllowed(IMAGE_MAX_BYTES), true);
  assert.equal(isImageByteSizeAllowed(IMAGE_MAX_BYTES + 1), false);
  assert.equal(isImageByteSizeAllowed(0), false);
  assert.equal(isImageByteSizeAllowed(Number.NaN), false);
});