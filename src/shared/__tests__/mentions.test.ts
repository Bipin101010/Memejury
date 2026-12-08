/* eslint-disable @typescript-eslint/no-floating-promises */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isRedditUsername,
  redditUserProfileUrl,
  splitMentions,
} from '../mentions.ts';

test('splitMentions links only valid Reddit usernames', () => {
  const parts = splitMentions('thanks u/spez, u/Some_User, u/spez-2026');
  const mentions = parts.filter((part) => part.type === 'mention');
  assert.deepEqual(
    mentions.map((part) => part.username),
    ['spez', 'Some_User', 'spez-2026']
  );
  assert.equal(
    parts.map((part) => part.value).join(''),
    'thanks u/spez, u/Some_User, u/spez-2026'
  );
});

test('splitMentions leaves invalid or oversized mentions as text', () => {
  const cases = ['u/ab', 'u/abcdefghijklmnopqrstuvwxy', 'au/spez', 'you/spez'];
  for (const value of cases) {
    const parts = splitMentions(value);
    assert.equal(
      parts.some((part) => part.type === 'mention'),
      false,
      `${value} should not become a mention`
    );
    assert.equal(parts.map((part) => part.value).join(''), value);
  }
});

test('redditUserProfileUrl builds only safe Reddit profile links', () => {
  assert.equal(
    redditUserProfileUrl('Some_User'),
    'https://www.reddit.com/user/Some_User'
  );
  assert.equal(redditUserProfileUrl('ab'), undefined);
  assert.equal(redditUserProfileUrl('bad name'), undefined);
  assert.equal(redditUserProfileUrl('bad/name'), undefined);
  assert.equal(redditUserProfileUrl('../spez'), undefined);
});

test('isRedditUsername enforces 3-20 safe characters', () => {
  assert.equal(isRedditUsername('abc'), true);
  assert.equal(isRedditUsername('a'.repeat(20)), true);
  assert.equal(isRedditUsername('ab'), false);
  assert.equal(isRedditUsername('a'.repeat(21)), false);
  assert.equal(isRedditUsername('has space'), false);
  assert.equal(isRedditUsername('has.dot'), false);
});