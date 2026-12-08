import { redis } from '@devvit/web/server';
import { levelForXp, weightedNetScore } from '../shared/scoring';
import { titleForRank } from '../shared/titles';
import type {
  CaptionEntry,
  CertificateRecord,
  CertificatesResponse,
} from '../shared/types';
import { keys } from './keys';
import { getOrCreatePlayer, getPlayerProfile } from './players';

export const CERTIFICATE_LIMIT = 365;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJson(raw: string | undefined): unknown {
  if (raw === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function readString(
  record: Record<string, unknown>,
  field: string,
  fallback: string
): string {
  const value = record[field];
  return typeof value === 'string' ? value : fallback;
}

function readNumber(
  record: Record<string, unknown>,
  field: string,
  fallback: number
): number {
  const value = record[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readBoolean(
  record: Record<string, unknown>,
  field: string,
  fallback: boolean
): boolean {
  const value = record[field];
  return typeof value === 'boolean' ? value : fallback;
}

function readOptionalString(
  record: Record<string, unknown>,
  field: string
): string | undefined {
  const value = record[field];
  return typeof value === 'string' ? value : undefined;
}

function parseCertificate(raw: string | undefined): CertificateRecord | undefined {
  const value = readJson(raw);
  if (!isRecord(value)) {
    return undefined;
  }
  const sessionId = readString(value, 'sessionId', '');
  if (sessionId.length === 0) {
    return undefined;
  }
  const record: CertificateRecord = {
    sessionId,
    dateKey: readString(value, 'dateKey', ''),
    caseId: readString(value, 'caseId', ''),
    caseTitle: readString(value, 'caseTitle', ''),
    captionId: readString(value, 'captionId', ''),
    caption: readString(value, 'caption', ''),
    rank: Math.max(0, Math.trunc(readNumber(value, 'rank', 0))),
    title: readString(value, 'title', ''),
    level: Math.max(0, Math.trunc(readNumber(value, 'level', 0))),
    levelTitle: readString(value, 'levelTitle', ''),
    aura: readNumber(value, 'aura', 0),
    wins: Math.max(0, Math.trunc(readNumber(value, 'wins', 0))),
    losses: Math.max(0, Math.trunc(readNumber(value, 'losses', 0))),
    netScore: Math.trunc(readNumber(value, 'netScore', 0)),
    isChampion: readBoolean(value, 'isChampion', false),
    resultAt: readNumber(value, 'resultAt', 0),
  };
  const imageUrl = readOptionalString(value, 'imageUrl');
  if (imageUrl !== undefined) {
    record.imageUrl = imageUrl;
  }
  const imageAssetId = readOptionalString(value, 'imageAssetId');
  if (imageAssetId !== undefined) {
    record.imageAssetId = imageAssetId;
  }
  const imageAlt = readOptionalString(value, 'imageAlt');
  if (imageAlt !== undefined) {
    record.imageAlt = imageAlt;
  }
  return record;
}

async function trimCertificates(userId: string): Promise<void> {
  try {
    const fields = await redis.hKeys(keys.certificates(userId));
    if (fields.length <= CERTIFICATE_LIMIT) {
      return;
    }
    const sorted = fields.slice().sort((a, b) => b.localeCompare(a));
    const excess = sorted.slice(CERTIFICATE_LIMIT);
    if (excess.length > 0) {
      await redis.hDel(keys.certificates(userId), excess);
    }
  } catch {
    // Trimming is best-effort; the newest archive entries still stand.
  }
}

export async function archiveCertificate(
  userId: string,
  username: string,
  sessionId: string,
  entry: CaptionEntry,
  rank: number,
  caseTitle: string,
  resultAt: number,
  isChampion: boolean,
  now: number
): Promise<void> {
  try {
    const profile =
      (await getPlayerProfile(userId)) ??
      (await getOrCreatePlayer(userId, username));
    const level = levelForXp(profile.xp);
    const wins = Math.max(0, Math.trunc(entry.wins ?? entry.votes));
    const losses = Math.max(0, Math.trunc(entry.losses ?? 0));
    const netScore = Math.trunc(
      entry.netScore ?? weightedNetScore(wins, losses)
    );

    let title = level.title;
    try {
      const boardRank = await redis.zRank(keys.lbAll(), userId);
      if (typeof boardRank === 'number') {
        title = titleForRank(boardRank + 1).title;
      }
    } catch {
      // The level title is the fallback when the board rank is unavailable.
    }

    const safeResultAt =
      Number.isFinite(resultAt) && resultAt > 0 ? resultAt : now;
    const record: CertificateRecord = {
      sessionId,
      dateKey: entry.dateKey,
      caseId: entry.caseId,
      caseTitle,
      captionId: entry.id,
      caption: entry.text,
      rank: Math.max(0, Math.trunc(rank)),
      title,
      level: level.level,
      levelTitle: level.title,
      aura: profile.aura ?? 0,
      wins,
      losses,
      netScore,
      isChampion,
      resultAt: safeResultAt,
    };
    if (entry.imageUrl !== undefined) {
      record.imageUrl = entry.imageUrl;
    }
    if (entry.imageAssetId !== undefined) {
      record.imageAssetId = entry.imageAssetId;
    }
    if (entry.imageAlt !== undefined) {
      record.imageAlt = entry.imageAlt;
    }

    await redis.hSetNX(
      keys.certificates(userId),
      sessionId,
      JSON.stringify(record)
    );
    await trimCertificates(userId);
  } catch {
    // Certificates are a best-effort archive; the verdict still stands.
  }
}

export async function getCertificates(
  userId: string
): Promise<CertificatesResponse> {
  try {
    const stored = await redis.hGetAll(keys.certificates(userId));
    const certificates: CertificateRecord[] = [];
    for (const raw of Object.values(stored)) {
      const record = parseCertificate(raw);
      if (record !== undefined) {
        certificates.push(record);
      }
    }
    certificates.sort((a, b) => b.resultAt - a.resultAt);
    return {
      status: 'ok',
      certificates: certificates.slice(0, CERTIFICATE_LIMIT),
    };
  } catch {
    return { status: 'ok', certificates: [] };
  }
}