import { context, reddit, redis } from '@devvit/web/server';
import type { ReportResponse } from '../shared/api';
import type { CaptionEntry } from '../shared/types';
import {
  getCaptionEntry,
  loadCaptionEntries,
  parseCaptionDate,
} from './caseService';
import { fail, isApiFailure } from './errors';
import { keys } from './keys';
import { checkRateLimit } from './rateLimit';
import type { UserRef } from './types';

export type ReportSummaryEntry = {
  captionId: string;
  count: number;
  reasons: string[];
};

export type ReportSummary = {
  dateKey: string;
  totalReports: number;
  captions: ReportSummaryEntry[];
};

export type ReportSummaryItem = {
  captionId: string;
  dateKey: string;
  count: number;
  reasons: string[];
  text: string;
};

const REPORT_REASONS: readonly string[] = [
  'harassment',
  'hate',
  'spam',
  'nsfw',
  'personal-info',
  'other',
];

const REPORT_REASON_SET = new Set<string>(REPORT_REASONS);
const REPORT_THRESHOLD = 3;
const REPORT_SUMMARY_LIMIT = 20;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseReportReason(raw: string): string | undefined {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(value)) {
    return undefined;
  }
  const reason = value.reason;
  return typeof reason === 'string' && reason.length > 0 ? reason : undefined;
}

function parseCount(raw: string | undefined): number {
  if (raw === undefined) {
    return 0;
  }
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

async function readReportCount(
  dateKey: string,
  captionId: string
): Promise<number> {
  try {
    const raw = await redis.hGet(keys.reportCounts(dateKey), captionId);
    return parseCount(raw);
  } catch {
    return 0;
  }
}

async function hideReportedCaption(
  dateKey: string,
  captionId: string,
  count: number,
  now: number
): Promise<void> {
  try {
    const entry = await getCaptionEntry(dateKey, captionId, now);
    if (entry === undefined) {
      return;
    }
    const updated: CaptionEntry = {
      ...entry,
      removed: true,
      reportCount: count,
    };
    await redis.hSet(keys.caseCaptions(dateKey), {
      [captionId]: JSON.stringify(updated),
    });
    if (!updated.isClerk && updated.authorId.length > 0) {
      try {
        await redis.zRem(keys.lbDaily(dateKey), [updated.authorId]);
      } catch {
        // Daily board cleanup is best-effort after a report-driven hide.
      }
    }
  } catch {
    // Hiding after reports is best-effort; the report count remains recorded.
  }
}

async function reportCaptionImpl(
  user: UserRef,
  captionId: string,
  reason: string,
  now: number
): Promise<ReportResponse> {
  const dateKey = parseCaptionDate(captionId);
  if (dateKey === undefined) {
    throw fail(
      "Clerk's Exhibits are court-authored and cannot be reported, counselor.",
      400,
      'caption_not_reportable'
    );
  }

  if (!REPORT_REASON_SET.has(reason)) {
    throw fail(
      'Please choose a valid report reason, counselor.',
      400,
      'invalid_report_reason'
    );
  }

  if (!(await checkRateLimit(user.userId, 'report', 10, 86400))) {
    throw fail(
      'You have filed too many reports today. Please try again tomorrow.',
      429,
      'report_rate_limited'
    );
  }

  const field = `${captionId}:${user.userId}`;
  const first = await redis.hSetNX(
    keys.reportUsers(dateKey),
    field,
    JSON.stringify({ reason, at: now })
  );

  if (first === 0) {
    const currentCount = await readReportCount(dateKey, captionId);
    return { status: 'ok', hidden: currentCount >= REPORT_THRESHOLD };
  }

  const count = await redis.hIncrBy(keys.reportCounts(dateKey), captionId, 1);
  if (count >= REPORT_THRESHOLD) {
    await hideReportedCaption(dateKey, captionId, count, now);
  }

  return { status: 'ok', hidden: count >= REPORT_THRESHOLD };
}

export async function reportCaption(
  user: UserRef,
  captionId: string,
  reason: string,
  now: number
): Promise<ReportResponse> {
  try {
    return await reportCaptionImpl(user, captionId, reason, now);
  } catch (error) {
    if (isApiFailure(error)) {
      throw error;
    }
    throw fail(
      'The report could not be filed. Please try again.',
      500,
      'report_failed'
    );
  }
}

async function isCurrentUserModerator(): Promise<boolean> {
  try {
    const current = await reddit.getCurrentUser();
    if (current === undefined) {
      return false;
    }
    const perms = current.modPermissions.get(context.subredditName);
    return perms !== undefined && perms.length > 0;
  } catch {
    return false;
  }
}

async function removeCaptionAsModImpl(
  user: UserRef,
  dateKey: string,
  captionId: string,
  reason: string,
  now: number
): Promise<void> {
  void user;
  void reason;

  if (!(await isCurrentUserModerator())) {
    throw fail(
      'Only moderators can remove captions, counselor.',
      403,
      'moderator_only'
    );
  }

  const entry = await getCaptionEntry(dateKey, captionId, now);
  if (entry === undefined) {
    throw fail(
      'That caption is no longer on the docket, counselor.',
      404,
      'caption_not_found'
    );
  }

  const updated: CaptionEntry = { ...entry, removed: true };
  await redis.hSet(keys.caseCaptions(dateKey), {
    [captionId]: JSON.stringify(updated),
  });

  if (!updated.isClerk && updated.authorId.length > 0) {
    try {
      await redis.zRem(keys.lbDaily(dateKey), [updated.authorId]);
    } catch {
      // Daily board cleanup is best-effort after a moderator removal.
    }
  }

  // Limitation: if the daily verdict was already computed, this removal does
  // not recompute or re-award points. The verdict snapshot is treated as final
  // so a hidden caption cannot double-award or rewrite past results.
}

export async function removeCaptionAsMod(
  user: UserRef,
  dateKey: string,
  captionId: string,
  reason: string,
  now: number
): Promise<void> {
  try {
    await removeCaptionAsModImpl(user, dateKey, captionId, reason, now);
  } catch (error) {
    if (isApiFailure(error)) {
      throw error;
    }
    throw fail(
      'The caption could not be removed. Please try again.',
      500,
      'remove_caption_failed'
    );
  }
}

export async function getReportSummary(
  dateKey: string
): Promise<ReportSummaryItem[]> {
  let counts: Record<string, string>;
  try {
    counts = await redis.hGetAll(keys.reportCounts(dateKey));
  } catch {
    return [];
  }

  const reportedIds: Array<{ captionId: string; count: number }> = [];
  for (const [captionId, raw] of Object.entries(counts)) {
    const count = parseCount(raw);
    if (count > 0) {
      reportedIds.push({ captionId, count });
    }
  }
  if (reportedIds.length === 0) {
    return [];
  }

  let entries: CaptionEntry[];
  try {
    entries = await loadCaptionEntries(dateKey, Date.now());
  } catch {
    entries = [];
  }
  const entryById = new Map<string, CaptionEntry>();
  for (const entry of entries) {
    entryById.set(entry.id, entry);
  }

  let reportUsers: Record<string, string>;
  try {
    reportUsers = await redis.hGetAll(keys.reportUsers(dateKey));
  } catch {
    reportUsers = {};
  }

  const reasonsByCaption = new Map<string, Set<string>>();
  for (const [field, raw] of Object.entries(reportUsers)) {
    const separator = field.lastIndexOf(':');
    if (separator <= 0) {
      continue;
    }
    const captionId = field.slice(0, separator);
    const reason = parseReportReason(raw);
    if (reason === undefined) {
      continue;
    }
    let reasons = reasonsByCaption.get(captionId);
    if (reasons === undefined) {
      reasons = new Set<string>();
      reasonsByCaption.set(captionId, reasons);
    }
    reasons.add(reason);
  }

  const items: ReportSummaryItem[] = [];
  for (const { captionId, count } of reportedIds) {
    const entry = entryById.get(captionId);
    if (entry === undefined || entry.removed === true) {
      continue;
    }
    const reasons = Array.from(reasonsByCaption.get(captionId) ?? []).sort();
    items.push({
      captionId,
      dateKey,
      count,
      reasons,
      text: entry.text,
    });
  }

  items.sort((a, b) => {
    if (a.count !== b.count) {
      return b.count - a.count;
    }
    return a.captionId.localeCompare(b.captionId);
  });

  return items.slice(0, REPORT_SUMMARY_LIMIT);
}