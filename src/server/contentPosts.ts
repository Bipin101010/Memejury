import {
  CONTENT_POST_LIMIT_MESSAGE,
  CONTENT_POST_RATE_CODE,
  CONTENT_POST_WINDOW_SECONDS,
  CONTENT_POSTS_PER_UTC_DAY,
} from '../shared/constants';
import { fail } from './errors';
import { checkRateLimit } from './rateLimit';

export const CONTENT_POST_ACTION = 'content-post';

export type ContentPostRateCheck = (
  userId: string,
  action: string,
  limit: number,
  windowSeconds: number
) => Promise<boolean>;

export async function enforceContentPostLimit(
  userId: string,
  check: ContentPostRateCheck = checkRateLimit
): Promise<void> {
  const allowed = await check(
    userId,
    CONTENT_POST_ACTION,
    CONTENT_POSTS_PER_UTC_DAY,
    CONTENT_POST_WINDOW_SECONDS
  );
  if (!allowed) {
    throw fail(CONTENT_POST_LIMIT_MESSAGE, 429, CONTENT_POST_RATE_CODE);
  }
}