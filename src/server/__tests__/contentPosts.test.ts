/* eslint-disable @typescript-eslint/no-floating-promises */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

function installServerTypeScriptResolver(): void {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        specifier.startsWith('.') &&
        context.parentURL !== undefined &&
        context.parentURL.endsWith('.ts')
      ) {
        const base = resolve(
          dirname(fileURLToPath(context.parentURL)),
          specifier
        );
        for (const candidate of [
          `${base}.ts`,
          `${base}.tsx`,
          resolve(base, 'index.ts'),
        ]) {
          if (existsSync(candidate)) {
            return { url: pathToFileURL(candidate).href, shortCircuit: true };
          }
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

installServerTypeScriptResolver();

const constants = await import('../../shared/constants');
const { enforceContentPostLimit } = await import('../contentPosts');

test('enforceContentPostLimit uses the combined 10-per-UTC-day bucket', async () => {
  let count = 0;
  const calls: Array<[string, string, number, number]> = [];
  const check = async (
    userId: string,
    action: string,
    limit: number,
    windowSeconds: number
  ): Promise<boolean> => {
    calls.push([userId, action, limit, windowSeconds]);
    count += 1;
    return count <= limit;
  };

  for (let index = 0; index < constants.CONTENT_POSTS_PER_UTC_DAY; index += 1) {
    await enforceContentPostLimit('t2_combined_limit_user', check);
  }

  assert.equal(calls.length, 10);
  for (const call of calls) {
    assert.deepEqual(call, [
      't2_combined_limit_user',
      'content-post',
      constants.CONTENT_POSTS_PER_UTC_DAY,
      constants.CONTENT_POST_WINDOW_SECONDS,
    ]);
  }
  assert.equal(constants.CONTENT_POST_WINDOW_SECONDS, 86400);

  await assert.rejects(
    () => enforceContentPostLimit('t2_combined_limit_user', check),
    (error: unknown): boolean => {
      assert.ok(error instanceof Error);
      const failure = error as {
        status?: number;
        code?: string;
        message?: string;
      };
      assert.equal(failure.status, 429);
      assert.equal(failure.code, constants.CONTENT_POST_RATE_CODE);
      assert.equal(failure.message, constants.CONTENT_POST_LIMIT_MESSAGE);
      return true;
    }
  );

  assert.equal(calls.length, 11);
  assert.equal(calls[10]?.[1], 'content-post');
  assert.equal(calls[10]?.[2], 10);
});
