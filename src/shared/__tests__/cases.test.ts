/* eslint-disable @typescript-eslint/no-floating-promises */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASES,
  getCaseForDate,
  getCaseIndexForDate,
} from '../cases.ts';

test('getCaseIndexForDate is stable for the same date', () => {
  const first = getCaseIndexForDate('2026-01-01');
  const second = getCaseIndexForDate('2026-01-01');
  assert.equal(first, second);
  assert.equal(Number.isInteger(first), true);
  assert.equal(first >= 0, true);
});

test('getCaseForDate throws a clear error while CASES is empty', () => {
  if (CASES.length === 0) {
    assert.throws(() => getCaseForDate('2026-01-01'), /CASES is empty/);
    return;
  }
  const first = getCaseForDate('2026-01-01');
  const second = getCaseForDate('2026-01-01');
  assert.equal(first.id, second.id);
});

test(
  'the deterministic index changes across consecutive days once CASES has 2+ entries',
  { skip: CASES.length < 2 ? 'CASES needs at least 2 entries' : false },
  () => {
    const dayOne = getCaseIndexForDate('2026-01-01');
    const dayTwo = getCaseIndexForDate('2026-01-02');
    assert.notEqual(dayOne, dayTwo);
    assert.equal(dayOne, 0);
  }
);