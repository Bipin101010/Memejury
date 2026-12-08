import { redis } from '@devvit/web/server';
import { currentSession } from '../shared/phases';
import type { FunnelEvent } from '../shared/types';
import { keys } from './keys';

const FUNNEL_EVENTS: readonly FunnelEvent[] = [
  'app_ready',
  'case_viewed',
  'verdict_viewed',
  'share_clicked',
  'subscribe_clicked',
  'tour_started',
  'tour_completed',
  'caption_submitted',
  'vote_cast',
];

const FUNNEL_EVENT_SET = new Set<string>(FUNNEL_EVENTS);

export function isFunnelEvent(value: string): value is FunnelEvent {
  return FUNNEL_EVENT_SET.has(value);
}

export async function trackFunnel(
  event: FunnelEvent,
  now = Date.now()
): Promise<void> {
  if (!isFunnelEvent(event)) {
    return;
  }
  try {
    await redis.hIncrBy(
      keys.funnel(currentSession(now).sessionId),
      event,
      1
    );
  } catch {
    // Funnel tracking is best-effort and must never fail gameplay.
  }
}
