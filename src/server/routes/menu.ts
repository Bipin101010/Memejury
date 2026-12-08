import { Hono } from 'hono';
import type { Context } from 'hono';
import type { MenuItemRequest, UiResponse } from '@devvit/web/shared';
import { context, redis } from '@devvit/web/server';
import {
  currentSession,
  previousSessionId,
  sessionDateKey,
} from '../../shared/phases';
import { announceVerdict, ensureDailyPost, runCourtClock } from '../courtClock';
import { getCaseForSession } from '../../shared/cases';
import { keys } from '../keys';
import { setPostId } from '../caseService';
import { createFreshDemoPost } from '../redditIntegration';
import { getReportSummary } from '../moderation';
import { getVerdict } from '../verdict';

export const menu = new Hono();

const REPORT_SUMMARY_PREVIEW = 8;
const REPORT_TEXT_SNIPPET = 80;

async function readMenuRequest(
  c: Context
): Promise<MenuItemRequest | undefined> {
  try {
    return await c.req.json<MenuItemRequest>();
  } catch {
    return undefined;
  }
}

function toast(text: string): UiResponse {
  return { showToast: { text, appearance: 'neutral' } };
}

function errorToast(error: unknown): UiResponse {
  const detail = error instanceof Error ? error.message : String(error);
  const message = detail.length > 160 ? `${detail.slice(0, 157)}...` : detail;
  return toast(`Something went wrong: ${message}`);
}

async function warnIfUnreadable(c: Context): Promise<void> {
  const request = await readMenuRequest(c);
  if (request === undefined) {
    console.warn('[menu] received an unreadable menu request');
  }
}

menu.post('/post-today', async (c) => {
  try {
    await warnIfUnreadable(c);
    const now = Date.now();
    const session = currentSession(now);
    const sessionId = session.sessionId;
    const result = await ensureDailyPost(sessionId, now);
    if (result.postId === undefined) {
      return c.json<UiResponse>(
        toast('No post could be created for today. Please try again.'),
        200
      );
    }

    const postId = result.postId;
    await redis.set(keys.demoPost(), postId, { nx: true });

    const url = `https://www.reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}`;
    return c.json<UiResponse>(
      {
        showToast: {
          text: "Today's case is live. This public post is your demo link — copy its URL.",
          appearance: 'success',
        },
        navigateTo: { url },
      },
      200
    );
  } catch (error) {
    console.error(`[menu] post-today failed: ${error}`);
    return c.json<UiResponse>(errorToast(error), 200);
  }
});

menu.post('/create-demo-post', async (c) => {
  try {
    await warnIfUnreadable(c);
    const now = Date.now();
    const sessionId = currentSession(now).sessionId;
    const caseDef = getCaseForSession(sessionId);
    const created = await createFreshDemoPost(caseDef, sessionId);
    if (created === undefined) {
      return c.json<UiResponse>(
        toast('A fresh demo post could not be created. Please try again.'),
        200
      );
    }

    await setPostId(sessionId, created.postId);
    await redis.set(keys.demoPost(), created.postId);

    return c.json<UiResponse>(
      {
        showToast: {
          text: 'Fresh demo post created. Copy its URL — this is the public demo.',
          appearance: 'success',
        },
        navigateTo: { url: created.url },
      },
      200
    );
  } catch (error) {
    console.error(`[menu] create-demo-post failed: ${error}`);
    return c.json<UiResponse>(errorToast(error), 200);
  }
});

menu.post('/run-clock', async (c) => {
  try {
    await warnIfUnreadable(c);
    const result = await runCourtClock(Date.now());
    const errorSuffix =
      result.errors.length > 0
        ? ` Errors: ${result.errors.length}.`
        : ' No errors.';
    return c.json<UiResponse>(
      toast(
        `Court clock ran. Post created: ${result.createdPost ? 'yes' : 'no'}. Jury announced: ${result.juryAnnounced ? 'yes' : 'no'}. Verdict computed: ${result.verdictComputed ? 'yes' : 'no'}.${errorSuffix}`
      ),
      200
    );
  } catch (error) {
    console.error(`[menu] run-clock failed: ${error}`);
    return c.json<UiResponse>(errorToast(error), 200);
  }
});

menu.post('/review-reports', async (c) => {
  try {
    await warnIfUnreadable(c);
    const now = Date.now();
    const session = currentSession(now);
    const sessionId = session.sessionId;
    const reports = await getReportSummary(sessionId);

    let summaryText = 'No reports today.';
    if (reports.length > 0) {
      summaryText = reports
        .slice(0, REPORT_SUMMARY_PREVIEW)
        .map((report) => {
          const reasons =
            report.reasons.length > 0
              ? report.reasons.join(', ')
              : 'unspecified';
          const snippet = report.text
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, REPORT_TEXT_SNIPPET);
          return `${report.count} x ${report.captionId} — ${reasons} — ${snippet}`;
        })
        .join('\n');
    }

    return c.json<UiResponse>(
      {
        showForm: {
          name: 'modRemoveCaption',
          form: {
            title: 'Review reported exhibits',
            acceptLabel: 'Remove caption',
            fields: [
              {
                name: 'summary',
                label: 'Reported exhibits (read only)',
                type: 'paragraph',
                defaultValue: summaryText,
                disabled: true,
              },
              {
                name: 'dateKey',
                label: 'Session key',
                type: 'string',
                defaultValue: sessionId,
                required: true,
              },
              {
                name: 'captionId',
                label: 'Caption id',
                type: 'string',
                required: true,
              },
              {
                name: 'reason',
                label: 'Removal reason',
                type: 'string',
                required: true,
              },
            ],
          },
        },
      },
      200
    );
  } catch (error) {
    console.error(`[menu] review-reports failed: ${error}`);
    return c.json<UiResponse>(errorToast(error), 200);
  }
});

menu.post('/force-verdict', async (c) => {
  try {
    await warnIfUnreadable(c);
    const now = Date.now();
    const sessionId = previousSessionId(currentSession(now).sessionId);
    const dateKey = sessionDateKey(sessionId);
    const verdict = await getVerdict(sessionId, now);
    const announced = await announceVerdict(sessionId, now);
    return c.json<UiResponse>(
      toast(
        `Verdict for ${dateKey}: ${verdict.status}. ${
          announced ? 'Announcement posted.' : 'No new announcement was posted.'
        }`
      ),
      200
    );
  } catch (error) {
    console.error(`[menu] force-verdict failed: ${error}`);
    return c.json<UiResponse>(errorToast(error), 200);
  }
});

menu.post('/funnel', async (c) => {
  try {
    await warnIfUnreadable(c);
    const sessionId = currentSession(Date.now()).sessionId;
    const dateKey = sessionDateKey(sessionId);
    const counts = await redis.hGetAll(keys.funnel(sessionId));
    const entries = Object.entries(counts).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    if (entries.length === 0) {
      return c.json<UiResponse>(toast('No events yet.'), 200);
    }

    const summary = entries
      .map(([event, raw]) => {
        const value = Number(raw);
        const count = Number.isFinite(value) ? Math.trunc(value) : 0;
        return `${event}: ${count}`;
      })
      .join(', ');
    return c.json<UiResponse>(
      toast(`Today's funnel (${dateKey}): ${summary}`),
      200
    );
  } catch (error) {
    console.error(`[menu] funnel failed: ${error}`);
    return c.json<UiResponse>(errorToast(error), 200);
  }
});