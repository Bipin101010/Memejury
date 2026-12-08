/* eslint-disable @typescript-eslint/no-floating-promises */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS, HOUR_MS } from '../constants.ts';
import {
  currentSession,
  formatCountdown,
  getSessionTimeline,
  getTimeline,
  isoWeekKey,
  msUntilNextUtcMidnight,
  nextDateKey,
  nextPhaseAt,
  parseDateKey,
  phaseFor,
  previousDateKey,
  utcDateKey,
} from '../phases.ts';

test('utcDateKey and parseDateKey round-trip', () => {
  assert.equal(utcDateKey(Date.UTC(2026, 0, 1)), '2026-01-01');
  assert.equal(utcDateKey(Date.UTC(2026, 11, 31, 23, 59, 59)), '2026-12-31');
  assert.equal(parseDateKey('2026-01-01'), Date.UTC(2026, 0, 1));
  assert.equal(parseDateKey('2026-12-31'), Date.UTC(2026, 11, 31));
});

test('getTimeline uses UTC midnight, 12h close, and 24h verdict', () => {
  const key = '2026-03-01';
  const opensAt = Date.UTC(2026, 2, 1);
  const timeline = getTimeline(key, opensAt);
  assert.equal(timeline.dateKey, key);
  assert.equal(timeline.opensAt, opensAt);
  assert.equal(timeline.submissionsCloseAt, opensAt + 12 * HOUR_MS);
  assert.equal(timeline.verdictAt, opensAt + DAY_MS);
  assert.equal(timeline.phase, 'submission');
});

test('phaseFor switches exactly at 12:00 and 24:00 UTC', () => {
  const key = '2026-03-01';
  const opensAt = Date.UTC(2026, 2, 1);
  const timeline = getTimeline(key, opensAt);
  const close = opensAt + 12 * HOUR_MS;
  const verdict = opensAt + DAY_MS;

  assert.equal(phaseFor(timeline, opensAt), 'submission');
  assert.equal(phaseFor(timeline, close - 1), 'submission');
  assert.equal(phaseFor(timeline, close), 'voting');
  assert.equal(phaseFor(timeline, verdict - 1), 'voting');
  assert.equal(phaseFor(timeline, verdict), 'final');
  assert.equal(timeline.phase, 'submission');
});

test('nextPhaseAt walks close -> verdict -> next cycle', () => {
  const key = '2026-03-01';
  const opensAt = Date.UTC(2026, 2, 1);
  const timeline = getTimeline(key, opensAt);
  const close = opensAt + 12 * HOUR_MS;
  const verdict = opensAt + DAY_MS;

  assert.equal(nextPhaseAt(timeline, opensAt), close);
  assert.equal(nextPhaseAt(timeline, close), verdict);
  assert.equal(nextPhaseAt(timeline, verdict), close + DAY_MS);
  assert.equal(nextPhaseAt(timeline, close + 1), verdict);
  assert.equal(nextPhaseAt(timeline, verdict + 1), close + DAY_MS);
});

test('previousDateKey and nextDateKey handle month and year rollover', () => {
  assert.equal(previousDateKey('2026-03-01'), '2026-02-28');
  assert.equal(nextDateKey('2026-02-28'), '2026-03-01');
  assert.equal(previousDateKey('2026-01-01'), '2025-12-31');
  assert.equal(nextDateKey('2026-12-31'), '2027-01-01');
});

test('leap day is preserved and navigable', () => {
  assert.equal(parseDateKey('2028-02-29'), Date.UTC(2028, 1, 29));
  assert.equal(previousDateKey('2028-03-01'), '2028-02-29');
  assert.equal(nextDateKey('2028-02-29'), '2028-03-01');
  assert.throws(() => parseDateKey('2027-02-29'), /does not exist/);
});

test('isoWeekKey handles ISO week-year boundaries', () => {
  assert.equal(isoWeekKey('2026-01-01'), '2026-W01');
  assert.equal(isoWeekKey('2026-01-04'), '2026-W01');
  assert.equal(isoWeekKey('2026-01-05'), '2026-W02');
  assert.equal(isoWeekKey('2025-12-29'), '2026-W01');
  assert.equal(isoWeekKey('2027-01-01'), '2026-W53');
  assert.equal(isoWeekKey('2028-01-01'), '2027-W52');
});

test('msUntilNextUtcMidnight and formatCountdown clamp correctly', () => {
  assert.equal(msUntilNextUtcMidnight(Date.UTC(2026, 11, 3, 23, 59, 0)), 60_000);
  assert.equal(msUntilNextUtcMidnight(Date.UTC(2026, 11, 3, 0, 0, 0)), DAY_MS);
  assert.equal(formatCountdown(3661000), '01:01:01');
  assert.equal(formatCountdown(999), '00:00:00');
  assert.equal(formatCountdown(-50), '00:00:00');
  assert.equal(formatCountdown(100 * HOUR_MS), '100:00:00');
});

test('invalid date keys throw clear errors', () => {
  assert.throws(() => parseDateKey('2026-13-01'), /Invalid date key/);
  assert.throws(() => parseDateKey('not-a-date'), /Invalid date key/);
});
test('session results use 12:00 UTC for Day and 00:00 UTC for Night', () => {
  const dayStart = Date.UTC(2026, 2, 1);
  const noon = dayStart + 12 * HOUR_MS;
  const midnight = dayStart + DAY_MS;

  const day = getSessionTimeline('2026-03-01-day', noon - 1);
  assert.equal(day.opensAt, dayStart);
  assert.equal(day.closesAt, noon - 2 * 60 * 1000);
  assert.equal(day.resultAt, noon);
  assert.equal(day.phase, 'sealed');

  const dayResult = getSessionTimeline('2026-03-01-day', noon);
  assert.equal(dayResult.phase, 'final');

  const night = getSessionTimeline('2026-03-01-night', midnight - 1);
  assert.equal(night.opensAt, noon);
  assert.equal(night.closesAt, midnight - 2 * 60 * 1000);
  assert.equal(night.resultAt, midnight);
  assert.equal(night.phase, 'sealed');

  const nightResult = getSessionTimeline('2026-03-01-night', midnight);
  assert.equal(nightResult.phase, 'final');

  assert.equal(currentSession(noon).sessionId, '2026-03-01-night');
  assert.equal(currentSession(midnight).sessionId, '2026-03-02-day');
});