/* eslint-disable @typescript-eslint/no-floating-promises */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES } from '../cases.ts';
import { CLERK_EXHIBITS, getClerkExhibitsForCase } from '../clerk.ts';
import {
  CLERK_BIO,
  CLERK_NAME,
  DEFENSE_BIO,
  DEFENSE_NAME,
  JUDGE_BIO,
  JUDGE_NAME,
  JUDGE_QUIPS,
  PROSECUTOR_BIO,
  PROSECUTOR_NAME,
  JURY_NAME,
} from '../judge.ts';
import { EXHIBITS } from '../exhibits.ts';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(TEST_DIR, '../../..');
const SHARED_DIR = resolve(REPO_ROOT, 'src/shared');

const CASE_CATEGORIES = [
  'School',
  'Gaming',
  'Tech',
  'Relationships',
  'Work',
  'Food',
  'Travel',
  'Internet',
  'Sports',
  'Animals',
  'Home',
  'Money',
] satisfies readonly string[];

const VALID_TAGS = new Set<string>([...CASE_CATEGORIES, 'all']);
const FORBIDDEN_SOURCE_MARKERS = ['TODO', 'lorem', '<%'];

function assertUnique(values: string[], label: string): void {
  assert.equal(new Set(values).size, values.length, `${label} must be unique`);
}

function assertNoForbiddenSourceText(value: string, label: string): void {
  for (const marker of FORBIDDEN_SOURCE_MARKERS) {
    assert.equal(
      value.includes(marker),
      false,
      `${label} must not contain "${marker}"`
    );
  }
}

const sourceFiles = [
  ['cases.ts', resolve(SHARED_DIR, 'cases.ts')],
  ['clerk.ts', resolve(SHARED_DIR, 'clerk.ts')],
  ['judge.ts', resolve(SHARED_DIR, 'judge.ts')],
  ['exhibits.ts', resolve(SHARED_DIR, 'exhibits.ts')],
  ['clerk-data-a.ts', resolve(SHARED_DIR, 'clerk-data-a.ts')],
  ['clerk-data-b.ts', resolve(SHARED_DIR, 'clerk-data-b.ts')],
  ['judge-data-a.ts', resolve(SHARED_DIR, 'judge-data-a.ts')],
  ['judge-data-b.ts', resolve(SHARED_DIR, 'judge-data-b.ts')],
] satisfies Array<[string, string]>;

for (const [label, filePath] of sourceFiles) {
  assert.equal(existsSync(filePath), true, `${label} must exist at ${filePath}`);
  assertNoForbiddenSourceText(readFileSync(filePath, 'utf8'), label);
}

test('CASES contains 36 unique, complete cases with balanced categories', () => {
  assert.equal(CASES.length, 36);
  assertUnique(
    CASES.map((definition) => definition.id),
    'case ids'
  );
  assertUnique(
    CASES.map((definition) => definition.scenario),
    'case scenarios'
  );

  const categoryCounts = new Map<string, number>();
  for (const definition of CASES) {
    assert.equal(
      CASE_CATEGORIES.includes(definition.category),
      true,
      `${definition.id} has unknown category "${definition.category}"`
    );
    categoryCounts.set(
      definition.category,
      (categoryCounts.get(definition.category) ?? 0) + 1
    );

    assert.ok(definition.title.trim().length > 0, `${definition.id} title is empty`);
    assert.ok(
      definition.scenario.trim().length > 0,
      `${definition.id} scenario is empty`
    );
    assert.equal(
      definition.scenario.includes('http://'),
      false,
      `${definition.id} scenario contains http://`
    );
    assert.equal(
      definition.scenario.includes('https://'),
      false,
      `${definition.id} scenario contains https://`
    );
    assert.equal(
      definition.scenario.includes('www.'),
      false,
      `${definition.id} scenario contains www.`
    );
    assertNoForbiddenSourceText(definition.title, `${definition.id} title`);
    assertNoForbiddenSourceText(definition.scenario, `${definition.id} scenario`);
  }

  for (const category of CASE_CATEGORIES) {
    assert.equal(
      categoryCounts.get(category) ?? 0,
      3,
      `category "${category}" must appear exactly 3 times`
    );
  }
});

test('CLERK_EXHIBITS are valid, unique, and cover every category', () => {
  assert.ok(CLERK_EXHIBITS.length >= 36);

  const exhibitIds = new Set(EXHIBITS.map((exhibit) => exhibit.id));
  assertUnique(
    CLERK_EXHIBITS.map((exhibit) => exhibit.id),
    'clerk exhibit ids'
  );
  assertUnique(
    CLERK_EXHIBITS.map((exhibit) => exhibit.text),
    'clerk exhibit texts'
  );

  for (const clerkExhibit of CLERK_EXHIBITS) {
    assert.ok(
      clerkExhibit.text.length >= 20 && clerkExhibit.text.length <= 150,
      `${clerkExhibit.id} text length must be 20-150, got ${clerkExhibit.text.length}`
    );
    assertNoForbiddenSourceText(clerkExhibit.text, clerkExhibit.id);

    const tags = clerkExhibit.tags ?? [];
    for (const tag of tags) {
      assert.equal(
        VALID_TAGS.has(tag),
        true,
        `${clerkExhibit.id} has invalid tag "${tag}"`
      );
    }

    const assetId = clerkExhibit.imageAssetId;
    assert.equal(
      typeof assetId,
      'string',
      `${clerkExhibit.id} must have an imageAssetId`
    );
    assert.ok(
      assetId !== undefined && exhibitIds.has(assetId),
      `${clerkExhibit.id} imageAssetId "${String(assetId)}" is not in EXHIBITS`
    );
  }

  for (const category of CASE_CATEGORIES) {
    const taggedCount = CLERK_EXHIBITS.filter((exhibit) =>
      (exhibit.tags ?? []).includes(category)
    ).length;
    assert.ok(
      taggedCount >= 2,
      `category "${category}" must have at least 2 clerk exhibits, got ${taggedCount}`
    );
  }
});

test('judge quips and court personas are populated', () => {
  assert.ok(JUDGE_QUIPS.length >= 36);
  assertUnique(JUDGE_QUIPS, 'judge quips');

  for (const quip of JUDGE_QUIPS) {
    assert.ok(quip.trim().length > 0, 'judge quip must be non-empty');
    assertNoForbiddenSourceText(quip, 'judge quip');
  }

  const requiredText = [
    ['JUDGE_NAME', JUDGE_NAME],
    ['PROSECUTOR_NAME', PROSECUTOR_NAME],
    ['DEFENSE_NAME', DEFENSE_NAME],
    ['CLERK_NAME', CLERK_NAME],
    ['JURY_NAME', JURY_NAME],
    ['JUDGE_BIO', JUDGE_BIO],
    ['PROSECUTOR_BIO', PROSECUTOR_BIO],
    ['DEFENSE_BIO', DEFENSE_BIO],
    ['CLERK_BIO', CLERK_BIO],
  ] satisfies Array<[string, string]>;

  for (const [label, value] of requiredText) {
    assert.ok(value.trim().length > 0, `${label} must be non-empty`);
    assertNoForbiddenSourceText(value, label);
  }
});

test('EXHIBITS are complete and resolve to existing SVG files', () => {
  assert.equal(EXHIBITS.length, 16);
  assertUnique(
    EXHIBITS.map((exhibit) => exhibit.id),
    'exhibit ids'
  );

  const exhibitIds = new Set(EXHIBITS.map((exhibit) => exhibit.id));

  for (const exhibit of EXHIBITS) {
    assert.equal(
      exhibit.file,
      `/exhibits/${exhibit.id}.svg`,
      `${exhibit.id} has unexpected file path "${exhibit.file}"`
    );
    const filePath = resolve(REPO_ROOT, 'public', exhibit.file.slice(1));
    assert.equal(
      existsSync(filePath),
      true,
      `${exhibit.id} file must exist at ${filePath}`
    );
    assertNoForbiddenSourceText(exhibit.label, `${exhibit.id} label`);
    assertNoForbiddenSourceText(exhibit.alt, `${exhibit.id} alt`);
  }

  for (const definition of CASES) {
    assert.ok(definition.exhibit, `${definition.id} must define an exhibit`);
    assert.equal(
      exhibitIds.has(definition.exhibit),
      true,
      `${definition.id} exhibit "${definition.exhibit}" is not in EXHIBITS`
    );
  }
});

test('getClerkExhibitsForCase is deterministic and returns distinct exhibits', () => {
  const firstCase = CASES[0];
  assert.ok(firstCase, 'CASES must contain a first case');

  const first = getClerkExhibitsForCase(firstCase, 4);
  const second = getClerkExhibitsForCase(firstCase, 4);

  assert.equal(first.length, 4);
  assert.equal(second.length, 4);
  assert.deepEqual(
    first.map((exhibit) => exhibit.id),
    second.map((exhibit) => exhibit.id)
  );
  assert.equal(new Set(first.map((exhibit) => exhibit.id)).size, 4);
});
