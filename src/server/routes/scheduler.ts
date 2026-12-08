import { Hono } from 'hono';
import { runCourtClock } from '../courtClock';

export const schedulerRoutes = new Hono();

schedulerRoutes.post('/court-clock', async (c) => {
  try {
    const result = await runCourtClock(Date.now());
    console.log(
      `[scheduler] court-clock ${result.dateKey} createdPost=${result.createdPost} juryAnnounced=${result.juryAnnounced} verdictComputed=${result.verdictComputed} errors=${result.errors.length}`
    );
    return c.json({ status: 'ok' }, 200);
  } catch (error) {
    console.error(`[scheduler] court-clock failed: ${error}`);
    return c.json(
      {
        status: 'ok',
        message: 'Court clock run failed; the scheduler will retry.',
      },
      200
    );
  }
});