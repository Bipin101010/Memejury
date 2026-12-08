import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, reddit } from '@devvit/web/server';
import { parseSessionId } from '../../shared/phases';
import { isApiFailure } from '../errors';
import { removeCaptionAsMod } from '../moderation';
import type { UserRef } from '../types';

type ModRemoveValues = {
  dateKey?: unknown;
  captionId?: unknown;
  reason?: unknown;
};

export const forms = new Hono();

function toast(text: string, success: boolean): UiResponse {
  return {
    showToast: {
      text,
      appearance: success ? 'success' : 'neutral',
    },
  };
}

forms.post('/mod-remove', async (c) => {
  let body: ModRemoveValues;
  try {
    body = await c.req.json<ModRemoveValues>();
  } catch {
    return c.json<UiResponse>(
      toast('The removal form could not be read.', false),
      200
    );
  }

  const dateKey = typeof body.dateKey === 'string' ? body.dateKey.trim() : '';
  const captionId =
    typeof body.captionId === 'string' ? body.captionId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  if (parseSessionId(dateKey) === undefined) {
    return c.json<UiResponse>(
      toast('A valid session key is required to remove a meme.', false),
      200
    );
  }
  if (captionId.length === 0) {
    return c.json<UiResponse>(
      toast('A caption id is required to remove a caption.', false),
      200
    );
  }
  if (reason.length === 0) {
    return c.json<UiResponse>(
      toast('A removal reason is required.', false),
      200
    );
  }

  const userId = context.userId;
  if (!userId) {
    return c.json<UiResponse>(
      toast('Only moderators can remove captions.', false),
      200
    );
  }

  try {
    const username =
      context.username ?? (await reddit.getCurrentUsername()) ?? 'anonymous';
    const user: UserRef = { userId, username };
    await removeCaptionAsMod(user, dateKey, captionId, reason, Date.now());
    return c.json<UiResponse>(
      toast(`Meme ${captionId} removed from ${dateKey}.`, true),
      200
    );
  } catch (error) {
    console.error(`[form] mod-remove failed: ${error}`);
    const text = isApiFailure(error)
      ? error.message
      : 'The caption could not be removed. Please try again.';
    return c.json<UiResponse>(toast(text, false), 200);
  }
});