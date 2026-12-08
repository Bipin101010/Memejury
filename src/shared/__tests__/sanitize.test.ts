/* eslint-disable @typescript-eslint/no-floating-promises */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeCaptionText,
  validateImageDataUrl,
  validateImageUrl,
} from '../scoring.ts';

test('sanitizeCaptionText trims, collapses whitespace, and normalizes quotes', () => {
  const result = sanitizeCaptionText('  \u201CHello    world\u201D\n');
  assert.equal(result.ok, true);
  assert.equal(result.text, '"Hello world"');
  assert.equal(result.error, undefined);
});

test('sanitizeCaptionText enforces length limits', () => {
  assert.equal(sanitizeCaptionText('a').ok, false);
  assert.equal(sanitizeCaptionText('abcdefghij'.repeat(22) + 'z').ok, false);
  assert.equal(sanitizeCaptionText('ok').ok, true);
  assert.equal(sanitizeCaptionText('abcdefghij'.repeat(22)).ok, true);
});

test('sanitizeCaptionText rejects links and invites', () => {
  assert.equal(sanitizeCaptionText('see https://example.com').ok, false);
  assert.equal(sanitizeCaptionText('visit www.example.com').ok, false);
  assert.equal(sanitizeCaptionText('join discord.gg/abc').ok, false);
  assert.equal(sanitizeCaptionText('join discord.com/invite/abc').ok, false);
  assert.equal(sanitizeCaptionText('the word https is fine').ok, true);
});

test('sanitizeCaptionText allows Reddit user mentions', () => {
  assert.equal(sanitizeCaptionText('thanks u/spez for the verdict').ok, true);
  assert.equal(sanitizeCaptionText('u/Some_User and u/spez-2026 agree').ok, true);
  assert.equal(
    sanitizeCaptionText('valid u/abc and too-short u/ab stay text').ok,
    true
  );
});

test('sanitizeCaptionText rejects HTML but keeps comparisons', () => {
  assert.equal(sanitizeCaptionText('hello <b>world</b> u/spez').ok, false);
  assert.equal(sanitizeCaptionText('<script>alert(1)</script>').ok, false);
  assert.equal(sanitizeCaptionText('3 < 5 and u/spez is fine').ok, true);
});

test('sanitizeCaptionText rejects repeated-character spam', () => {
  assert.equal(sanitizeCaptionText(`l${'o'.repeat(14)}l`).ok, false);
  assert.equal(sanitizeCaptionText(`l${'o'.repeat(12)}l`).ok, true);
});

test('sanitizeCaptionText rejects long all-caps shouting but allows acronyms', () => {
  assert.equal(
    sanitizeCaptionText('THIS IS A VERY LOUD CAPTION WITH NO QUIET PARTS').ok,
    false
  );
  assert.equal(sanitizeCaptionText('NASA said no and that is final').ok, true);
});

test('sanitizeCaptionText rejects abuse and control characters', () => {
  assert.equal(sanitizeCaptionText('kys').ok, false);
  assert.equal(sanitizeCaptionText('hello\u0007there').ok, false);
  assert.equal(sanitizeCaptionText('hello\tthere').ok, true);
});

test('sanitizeCaptionText does not false-positive on common words', () => {
  assert.equal(sanitizeCaptionText('The class president forgot the snacks').ok, true);
  assert.equal(sanitizeCaptionText('I cannot believe the vending machine won').ok, true);
});

test('validateImageUrl accepts only https Reddit image hosts and exhibit paths', () => {
  assert.equal(validateImageUrl('https://i.redd.it/abc.png').ok, true);
  assert.equal(validateImageUrl('https://preview.redd.it/abc.jpg').ok, true);
  assert.equal(validateImageUrl('https://media.redd.it/abc.webp').ok, true);
  assert.equal(validateImageUrl('https://styles.redditmedia.com/abc.png').ok, true);
  assert.equal(validateImageUrl('/exhibits/evidence-1.png').ok, true);

  assert.equal(validateImageUrl('http://i.redd.it/abc.png').ok, false);
  assert.equal(validateImageUrl('https://evil.com/abc.png').ok, false);
  assert.equal(validateImageUrl('https://i.redd.it.evil.com/abc.png').ok, false);
  assert.equal(validateImageUrl('javascript:alert(1)').ok, false);
  assert.equal(validateImageUrl('/exhibits/../secret.png').ok, false);
  assert.equal(validateImageUrl('/exhibits/a b.png').ok, false);
});

test('validateImageDataUrl accepts supported base64 image data under the limit', () => {
  const result = validateImageDataUrl('data:image/png;base64,iVBORw0KGgo=');
  assert.equal(result.ok, true);
  assert.equal(result.mime, 'image/png');
  assert.equal(result.bytes, 8);

  const spaced = validateImageDataUrl('data:image/webp;base64,iVBO Rw0K Ggo=');
  assert.equal(spaced.ok, true);
  assert.equal(spaced.mime, 'image/webp');
});

test('validateImageDataUrl rejects unsupported payloads and accepts large ones under 20 MB', () => {
  assert.equal(
    validateImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=').ok,
    false
  );
  assert.equal(validateImageDataUrl('data:image/png;base64,!!!!').ok, false);
  assert.equal(validateImageDataUrl('data:image/png;base64,').ok, false);

  const aboveOldCap = 'A'.repeat(2_100_000);
  assert.equal(
    validateImageDataUrl(`data:image/png;base64,${aboveOldCap}`).ok,
    true
  );
});
