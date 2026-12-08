/* eslint-disable @typescript-eslint/no-floating-promises */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_MS,
  HOUR_MS,
  SESSION_OPEN_MS,
  SESSION_SEALED_MS,
  SESSIONS_PER_DAY,
} from '../constants.ts';
import {
  CASES,
  getCaseForSession,
  getCaseIndexForSession,
} from '../cases.ts';
import {
  currentSession,
  getSessionTimeline,
  nextSessionId,
  parseSessionId,
  previousSessionId,
  sessionDateKey,
  sessionForNow,
  sessionIdAt,
  sessionIdFor,
} from '../phases.ts';

const DAY_KEY = '2026-03-01';
const DAY_START = Date.UTC(2026, 2, 1);

test('session window constants describe two 11h58 sessions per day', () => {
  assert.equal(SESSION_OPEN_MS, 11 * HOUR_MS + 58 * 60 * 1000);
  assert.equal(SESSION_OPEN_MS, 43_080_000);
  assert.equal(SESSION_SEALED_MS, 2 * 60 * 1000);
  assert.equal(SESSION_SEALED_MS, 120_000);
  assert.equal(SESSIONS_PER_DAY, 2);
  assert.equal(SESSION_OPEN_MS + SESSION_SEALED_MS, DAY_MS / 2);
});

test('day session opens 00:00, closes 11:58, seals until 12:00, then final', () => {
  const sessionId = sessionIdFor(DAY_KEY, 'day');
  const opensAt = DAY_START;
  const closesAt = opensAt + SESSION_OPEN_MS;
  const resultAt = opensAt + DAY_MS / 2;

  const atOpen = getSessionTimeline(sessionId, opensAt);
  assert.equal(atOpen.dateKey, DAY_KEY);
  assert.equal(atOpen.session, 'day');
  assert.equal(atOpen.sessionId, sessionId);
  assert.equal(atOpen.opensAt, opensAt);
  assert.equal(atOpen.closesAt, closesAt);
  assert.equal(atOpen.sealedUntil, resultAt);
  assert.equal(atOpen.resultAt, resultAt);
  assert.equal(atOpen.phase, 'open');
  assert.equal(atOpen.canPost, true);
  assert.equal(atOpen.canVote, true);

  const lastOpenMs = getSessionTimeline(sessionId, closesAt - 1);
  assert.equal(lastOpenMs.phase, 'open');
  assert.equal(lastOpenMs.canPost, true);
  assert.equal(lastOpenMs.canVote, true);

  const atClose = getSessionTimeline(sessionId, closesAt);
  assert.equal(atClose.phase, 'sealed');
  assert.equal(atClose.canPost, false);
  assert.equal(atClose.canVote, false);

  const stillSealed = getSessionTimeline(sessionId, resultAt - 1);
  assert.equal(stillSealed.phase, 'sealed');
  assert.equal(stillSealed.canPost, false);
  assert.equal(stillSealed.canVote, false);

  const atResult = getSessionTimeline(sessionId, resultAt);
  assert.equal(atResult.phase, 'final');
  assert.equal(atResult.canPost, false);
  assert.equal(atResult.canVote, false);
});

test('night session opens 12:00, closes 23:58, results at next 00:00', () => {
  const sessionId = sessionIdFor(DAY_KEY, 'night');
  const opensAt = DAY_START + DAY_MS / 2;
  const closesAt = opensAt + SESSION_OPEN_MS;
  const resultAt = DAY_START + DAY_MS;

  const atOpen = getSessionTimeline(sessionId, opensAt);
  assert.equal(atOpen.session, 'night');
  assert.equal(atOpen.opensAt, opensAt);
  assert.equal(atOpen.closesAt, closesAt);
  assert.equal(atOpen.sealedUntil, resultAt);
  assert.equal(atOpen.resultAt, resultAt);
  assert.equal(atOpen.phase, 'open');
  assert.equal(atOpen.canPost, true);
  assert.equal(atOpen.canVote, true);

  assert.equal(getSessionTimeline(sessionId, closesAt - 1).phase, 'open');
  assert.equal(getSessionTimeline(sessionId, closesAt).phase, 'sealed');
  assert.equal(getSessionTimeline(sessionId, resultAt - 1).phase, 'sealed');
  assert.equal(getSessionTimeline(sessionId, resultAt).phase, 'final');
});

test('currentSession follows noon and midnight boundaries', () => {
  const beforeNoon = Date.UTC(2026, 2, 1, 11, 59, 0);
  const day = currentSession(beforeNoon);
  assert.equal(day.dateKey, DAY_KEY);
  assert.equal(day.session, 'day');
  assert.equal(day.sessionId, '2026-03-01-day');
  assert.equal(day.timeline.phase, 'sealed');

  const atNoon = Date.UTC(2026, 2, 1, 12, 0, 0);
  const night = currentSession(atNoon);
  assert.equal(night.dateKey, DAY_KEY);
  assert.equal(night.session, 'night');
  assert.equal(night.sessionId, '2026-03-01-night');
  assert.equal(night.timeline.phase, 'open');

  const beforeMidnight = Date.UTC(2026, 2, 1, 23, 59, 0);
  const sealedNight = currentSession(beforeMidnight);
  assert.equal(sealedNight.sessionId, '2026-03-01-night');
  assert.equal(sealedNight.timeline.phase, 'sealed');

  const atMidnight = Date.UTC(2026, 2, 2, 0, 0, 0);
  const nextDay = currentSession(atMidnight);
  assert.equal(nextDay.dateKey, '2026-03-02');
  assert.equal(nextDay.session, 'day');
  assert.equal(nextDay.sessionId, '2026-03-02-day');
  assert.equal(nextDay.timeline.phase, 'open');
});

test('sessionForNow and sessionIdAt use the UTC hour split', () => {
  assert.equal(sessionForNow(Date.UTC(2026, 2, 1, 0, 0)), 'day');
  assert.equal(sessionForNow(Date.UTC(2026, 2, 1, 11, 59)), 'day');
  assert.equal(sessionForNow(Date.UTC(2026, 2, 1, 12, 0)), 'night');
  assert.equal(sessionForNow(Date.UTC(2026, 2, 1, 23, 59)), 'night');

  assert.equal(sessionIdAt(Date.UTC(2026, 2, 1, 11, 59)), '2026-03-01-day');
  assert.equal(sessionIdAt(Date.UTC(2026, 2, 1, 12, 0)), '2026-03-01-night');
  assert.equal(sessionIdAt(Date.UTC(2026, 2, 2, 0, 0)), '2026-03-02-day');
});

test('parseSessionId accepts only YYYY-MM-DD-day or YYYY-MM-DD-night', () => {
  assert.deepEqual(parseSessionId('2026-03-01-day'), {
    dateKey: '2026-03-01',
    session: 'day',
  });
  assert.deepEqual(parseSessionId('2026-03-01-night'), {
    dateKey: '2026-03-01',
    session: 'night',
  });
  assert.deepEqual(parseSessionId('2028-02-29-day'), {
    dateKey: '2028-02-29',
    session: 'day',
  });

  assert.equal(parseSessionId('2026-03-01'), undefined);
  assert.equal(parseSessionId('2026-03-01-morning'), undefined);
  assert.equal(parseSessionId('2026-03-01-night-extra'), undefined);
  assert.equal(parseSessionId('2026-03-01-DAY'), undefined);
  assert.equal(parseSessionId('2027-02-29-day'), undefined);
  assert.equal(parseSessionId('not-a-date'), undefined);

  assert.equal(sessionDateKey('2026-03-01-night'), '2026-03-01');
});

test('previousSessionId and nextSessionId cross noon and midnight', () => {
  assert.equal(previousSessionId('2026-03-01-day'), '2026-02-28-night');
  assert.equal(nextSessionId('2026-03-01-day'), '2026-03-01-night');
  assert.equal(previousSessionId('2026-03-01-night'), '2026-03-01-day');
  assert.equal(nextSessionId('2026-03-01-night'), '2026-03-02-day');

  assert.equal(previousSessionId('2026-01-01-day'), '2025-12-31-night');
  assert.equal(nextSessionId('2026-12-31-night'), '2027-01-01-day');
  assert.equal(nextSessionId(previousSessionId('2026-03-01-day')), '2026-03-01-day');
});

test('getCaseForSession returns stable, distinct adjacent cases', () => {
  if (CASES.length < 2) {
    return;
  }
  const dayCase = getCaseForSession('2026-03-01-day');
  const nightCase = getCaseForSession('2026-03-01-night');
  assert.notEqual(dayCase.id, nightCase.id);
  assert.equal(getCaseForSession('2026-03-01-day').id, dayCase.id);
  assert.equal(getCaseForSession('2026-03-01-night').id, nightCase.id);

  const dayIndex = getCaseIndexForSession('2026-03-01-day');
  const nightIndex = getCaseIndexForSession('2026-03-01-night');
  assert.equal(nightIndex, (dayIndex + 1) % CASES.length);
});

test('case rotation advances two cases per day and covers every case', () => {
  if (CASES.length < 2) {
    return;
  }
  const dayIndex = getCaseIndexForSession('2026-01-01-day');
  const nextDayIndex = getCaseIndexForSession('2026-01-02-day');
  assert.equal(nextDayIndex, (dayIndex + SESSIONS_PER_DAY) % CASES.length);
  assert.equal(dayIndex, 0);

  assert.equal(
    getCaseIndexForSession('2026-01-02-night'),
    (getCaseIndexForSession('2026-01-01-night') + SESSIONS_PER_DAY) % CASES.length
  );

  const seen = new Set<number>();
  for (let offset = 0; offset < CASES.length; offset += 1) {
    const dateKey = new Date(Date.UTC(2026, 0, 1 + offset))
      .toISOString()
      .slice(0, 10);
    seen.add(getCaseIndexForSession(sessionIdFor(dateKey, 'day')));
    seen.add(getCaseIndexForSession(sessionIdFor(dateKey, 'night')));
  }
  assert.equal(seen.size, CASES.length);
});
test('session results are due at 12:00 for Day and 00:00 for Night', () => {
  const dayId = sessionIdFor(DAY_KEY, 'day');
  const nightId = sessionIdFor(DAY_KEY, 'night');
  const noon = DAY_START + DAY_MS / 2;
  const midnight = DAY_START + DAY_MS;

  const dayAt11_59 = getSessionTimeline(dayId, noon - 60_000);
  assert.equal(dayAt11_59.phase, 'sealed');
  assert.equal(dayAt11_59.resultAt, noon);

  const dayAt12_00 = getSessionTimeline(dayId, noon);
  assert.equal(dayAt12_00.phase, 'final');
  assert.equal(dayAt12_00.resultAt, noon);

  const nightAt23_59 = getSessionTimeline(nightId, midnight - 60_000);
  assert.equal(nightAt23_59.phase, 'sealed');
  assert.equal(nightAt23_59.resultAt, midnight);

  const nightAt00_00 = getSessionTimeline(nightId, midnight);
  assert.equal(nightAt00_00.phase, 'final');
  assert.equal(nightAt00_00.resultAt, midnight);

  const atNoon = currentSession(noon);
  assert.equal(atNoon.sessionId, '2026-03-01-night');
  assert.equal(atNoon.timeline.opensAt, noon);
  assert.equal(atNoon.timeline.phase, 'open');
  assert.equal(getSessionTimeline('2026-03-01-day', noon).phase, 'final');

  const atMidnight = currentSession(midnight);
  assert.equal(atMidnight.sessionId, '2026-03-02-day');
  assert.equal(atMidnight.timeline.opensAt, midnight);
  assert.equal(atMidnight.timeline.phase, 'open');
  assert.equal(getSessionTimeline('2026-03-01-night', midnight).phase, 'final');
});