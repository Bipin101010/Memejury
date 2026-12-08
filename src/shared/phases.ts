import {
  DAY_MS,
  HOUR_MS,
  SESSION_OPEN_MS,
  SESSION_SEALED_MS,
  SUBMISSION_WINDOW_MS,
} from './constants.ts';
import type {
  CaseTimeline,
  Phase,
  Session,
  SessionPhase,
  SessionTimeline,
} from './types.ts';

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const SESSION_ID_PATTERN = /^(\d{4})-(\d{2})-(\d{2})-(day|night)$/;

export type TimelineBounds = Pick<
  CaseTimeline,
  'opensAt' | 'submissionsCloseAt' | 'verdictAt'
>;

export function utcDateKey(d: Date | number): string {
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) {
    throw new Error('utcDateKey received an invalid date');
  }
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(key: string): number {
  const match = DATE_KEY_PATTERN.exec(key);
  if (!match) {
    throw new Error(`Invalid date key "${key}". Expected YYYY-MM-DD.`);
  }
  const yearText = match[1];
  const monthText = match[2];
  const dayText = match[3];
  if (!yearText || !monthText || !dayText) {
    throw new Error(`Invalid date key "${key}". Expected YYYY-MM-DD.`);
  }
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const timestamp = Date.UTC(year, month - 1, day);
  const check = new Date(timestamp);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid date key "${key}". The date does not exist.`);
  }
  return timestamp;
}

export function isValidDateKey(key: string): boolean {
  try {
    parseDateKey(key);
    return true;
  } catch {
    return false;
  }
}

export function phaseFor(timeline: TimelineBounds, now: number): Phase {
  if (now < timeline.submissionsCloseAt) {
    return 'submission';
  }
  if (now < timeline.verdictAt) {
    return 'voting';
  }
  return 'final';
}

export type CourtWindow = {
  sessionPhase: SessionPhase;
  canPost: boolean;
  canVote: boolean;
  closesAt: number;
  resultAt: number;
  middayAt: number;
};

/**
 * The court is open for both posting and W/L from 00:00 to 11:58 and from
 * 12:00 to 23:58. Each half closes for a two-minute seal before its result.
 * The midday result is a snapshot; the midnight result is the final verdict.
 */
export function courtWindow(dateKey: string, now: number): CourtWindow {
  const opensAt = parseDateKey(dateKey);
  const middayAt = opensAt + 12 * HOUR_MS;
  const finalAt = opensAt + DAY_MS;
  const morningClose = middayAt - SESSION_SEALED_MS;
  const nightClose = finalAt - SESSION_SEALED_MS;

  if (now < morningClose) {
    return {
      sessionPhase: 'open',
      canPost: true,
      canVote: true,
      closesAt: morningClose,
      resultAt: middayAt,
      middayAt,
    };
  }
  if (now < middayAt) {
    return {
      sessionPhase: 'sealed',
      canPost: false,
      canVote: false,
      closesAt: morningClose,
      resultAt: middayAt,
      middayAt,
    };
  }
  if (now < nightClose) {
    return {
      sessionPhase: 'open',
      canPost: true,
      canVote: true,
      closesAt: nightClose,
      resultAt: finalAt,
      middayAt,
    };
  }
  if (now < finalAt) {
    return {
      sessionPhase: 'sealed',
      canPost: false,
      canVote: false,
      closesAt: nightClose,
      resultAt: finalAt,
      middayAt,
    };
  }
  return {
    sessionPhase: 'final',
    canPost: false,
    canVote: false,
    closesAt: nightClose,
    resultAt: finalAt,
    middayAt,
  };
}

export function getTimeline(dateKey: string, now: number = Date.now()): CaseTimeline {
  const opensAt = parseDateKey(dateKey);
  const submissionsCloseAt = opensAt + SUBMISSION_WINDOW_MS;
  const verdictAt = opensAt + DAY_MS;
  const timeline: TimelineBounds = { opensAt, submissionsCloseAt, verdictAt };
  return {
    dateKey,
    opensAt,
    submissionsCloseAt,
    verdictAt,
    phase: phaseFor(timeline, now),
    closesAt: opensAt + 12 * HOUR_MS - SESSION_SEALED_MS,
    middayAt: opensAt + 12 * HOUR_MS,
  };
}

export function nextPhaseAt(timeline: TimelineBounds, now: number): number {
  if (now < timeline.submissionsCloseAt) {
    return timeline.submissionsCloseAt;
  }
  if (now < timeline.verdictAt) {
    return timeline.verdictAt;
  }
  const nextSubmissionClose =
    timeline.submissionsCloseAt +
    (Math.floor((now - timeline.submissionsCloseAt) / DAY_MS) + 1) * DAY_MS;
  const nextVerdict =
    timeline.verdictAt +
    (Math.floor((now - timeline.verdictAt) / DAY_MS) + 1) * DAY_MS;
  return Math.min(nextSubmissionClose, nextVerdict);
}

export function previousDateKey(dateKey: string): string {
  return utcDateKey(parseDateKey(dateKey) - DAY_MS);
}

export function nextDateKey(dateKey: string): string {
  return utcDateKey(parseDateKey(dateKey) + DAY_MS);
}

export function isoWeekKey(dateKey: string): string {
  const date = new Date(parseDateKey(dateKey));
  const dayIndex = (date.getUTCDay() + 6) % 7;
  const thursday = new Date(date.getTime());
  thursday.setUTCDate(thursday.getUTCDate() - dayIndex + 3);
  const isoYear = thursday.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  const firstDayIndex = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayIndex + 3);
  const week =
    1 +
    Math.round(
      (thursday.getTime() - firstThursday.getTime()) / (7 * DAY_MS)
    );
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

export function msUntilNextUtcMidnight(now: Date | number = Date.now()): number {
  const date = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(date.getTime())) {
    throw new Error('msUntilNextUtcMidnight received an invalid date');
  }
  const nextMidnight = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1
  );
  return Math.max(0, nextMidnight - date.getTime());
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
    2,
    '0'
  )}:${String(seconds).padStart(2, '0')}`;
}

export function sessionIdFor(dateKey: string, session: Session): string {
  return `${dateKey}-${session}`;
}

export function parseSessionId(
  id: string
): { dateKey: string; session: Session } | undefined {
  const match = SESSION_ID_PATTERN.exec(id);
  if (!match) {
    return undefined;
  }
  const yearText = match[1];
  const monthText = match[2];
  const dayText = match[3];
  const sessionText = match[4];
  if (!yearText || !monthText || !dayText || !sessionText) {
    return undefined;
  }
  if (sessionText !== 'day' && sessionText !== 'night') {
    return undefined;
  }
  const dateKey = `${yearText}-${monthText}-${dayText}`;
  if (!isValidDateKey(dateKey)) {
    return undefined;
  }
  return { dateKey, session: sessionText };
}

function parseSessionIdOrThrow(
  id: string
): { dateKey: string; session: Session } {
  const parsed = parseSessionId(id);
  if (!parsed) {
    throw new Error(
      `Invalid session id "${id}". Expected YYYY-MM-DD-day or YYYY-MM-DD-night.`
    );
  }
  return parsed;
}

export function sessionForNow(now: number): Session {
  return new Date(now).getUTCHours() < 12 ? 'day' : 'night';
}

export function getSessionTimeline(
  sessionId: string,
  now: number
): SessionTimeline {
  const parsed = parseSessionIdOrThrow(sessionId);
  const dayStart = parseDateKey(parsed.dateKey);
  const opensAt =
    parsed.session === 'day' ? dayStart : dayStart + DAY_MS / 2;
  const closesAt = opensAt + SESSION_OPEN_MS;
  const sealedUntil = opensAt + SESSION_OPEN_MS + SESSION_SEALED_MS;
  const phase: SessionPhase =
    now < closesAt ? 'open' : now < sealedUntil ? 'sealed' : 'final';
  return {
    dateKey: parsed.dateKey,
    session: parsed.session,
    sessionId,
    opensAt,
    closesAt,
    sealedUntil,
    resultAt: sealedUntil,
    phase,
    canPost: phase === 'open',
    canVote: phase === 'open',
  };
}

export function currentSession(now: number): {
  dateKey: string;
  session: Session;
  sessionId: string;
  timeline: SessionTimeline;
} {
  const dateKey = utcDateKey(now);
  const session = sessionForNow(now);
  const sessionId = sessionIdFor(dateKey, session);
  return {
    dateKey,
    session,
    sessionId,
    timeline: getSessionTimeline(sessionId, now),
  };
}

export function previousSessionId(sessionId: string): string {
  const parsed = parseSessionIdOrThrow(sessionId);
  return parsed.session === 'day'
    ? sessionIdFor(previousDateKey(parsed.dateKey), 'night')
    : sessionIdFor(parsed.dateKey, 'day');
}

export function nextSessionId(sessionId: string): string {
  const parsed = parseSessionIdOrThrow(sessionId);
  return parsed.session === 'day'
    ? sessionIdFor(parsed.dateKey, 'night')
    : sessionIdFor(nextDateKey(parsed.dateKey), 'day');
}

export function sessionDateKey(sessionId: string): string {
  return parseSessionIdOrThrow(sessionId).dateKey;
}

export function sessionIdAt(now: number): string {
  return currentSession(now).sessionId;
}