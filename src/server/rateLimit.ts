import { redis } from '@devvit/web/server';
import { keys } from './keys';

export async function checkRateLimit(
  userId: string,
  action: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  if (limit <= 0 || windowSeconds <= 0) {
    return false;
  }
  const windowMs = windowSeconds * 1000;
  const bucket = String(Math.floor(Date.now() / windowMs));
  const key = keys.rate(action, userId, bucket);
  try {
    const count = await redis.incrBy(key, 1);
    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }
    return count <= limit;
  } catch {
    return true;
  }
}
