import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { runCourtClock } from '../courtClock';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const result = await runCourtClock(Date.now());
    console.log(
      `[triggers] on-app-install court clock ${result.dateKey} createdPost=${result.createdPost} errors=${result.errors.length}`
    );
  } catch (error) {
    console.error(`[triggers] on-app-install failed: ${error}`);
  }
  return c.json<TriggerResponse>({}, 200);
});