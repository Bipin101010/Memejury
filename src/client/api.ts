import type {
  CaptionDeleteResponse,
  CaptionSubmitResponse,
  CaseView,
  CertificatesResponse,
  ExhibitUploadResponse,
  FunnelEvent,
  GalleryResponse,
  HealthResponse,
  InitResponse,
  LeaderboardResponse,
  ProfileResponse,
  RepliesResponse,
  ReplyResponse,
  ReportResponse,
  ShareResponse,
  SubmitCaptionRequest,
  SubscribeResponse,
  VerdictView,
  VoteResponse,
} from '../shared/api';
import type { Reaction, SubmitImageInput } from '../shared/types';

type HttpMethod = 'GET' | 'POST' | 'DELETE';

type ErrorPayload = {
  message: string | undefined;
  code: string | undefined;
};

export type ShareKind =
  | 'result'
  | 'verdict'
  | 'badge'
  | 'meme'
  | 'certificate';

export type ShareOptions = {
  kind: ShareKind;
  caseId?: string;
  captionId?: string;
  sessionId?: string;
  channel?: 'reddit' | 'external';
};

type ExhibitBody = {
  url?: string;
  dataUrl?: string;
  alt?: string;
};

const REQUEST_TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    if (code !== undefined) {
      this.code = code;
    }
  }
}

function fallbackMessage(status: number): string {
  switch (status) {
    case 400:
      return 'The court could not accept that request.';
    case 401:
      return 'Sign in to Reddit to take part in the case.';
    case 403:
      return 'You do not have permission to do that.';
    case 404:
      return 'That courtroom record could not be found.';
    case 409:
      return 'The case has already moved on. Refresh to catch up.';
    case 429:
      return 'You are moving too fast. Please wait a moment and try again.';
    case 502:
    case 503:
    case 504:
      return 'The court is temporarily unavailable. Please try again.';
    default:
      return 'Something went wrong in the court. Please try again.';
  }
}

function readErrorPayload(payload: unknown): ErrorPayload {
  if (typeof payload !== 'object' || payload === null) {
    return { message: undefined, code: undefined };
  }
  const message =
    'message' in payload && typeof payload.message === 'string'
      ? payload.message
      : undefined;
  const code =
    'code' in payload && typeof payload.code === 'string'
      ? payload.code
      : undefined;
  return { message, code };
}

function parseErrorBody(text: string): unknown {
  if (text.length === 0) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function request<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const init: RequestInit = {
    method,
    credentials: 'same-origin',
    headers,
    signal: controller.signal,
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(path, init);
    const text = await response.text();

    if (!response.ok) {
      const errorPayload = readErrorPayload(parseErrorBody(text));
      throw new ApiError(
        errorPayload.message ?? fallbackMessage(response.status),
        response.status,
        errorPayload.code
      );
    }

    if (text.length === 0) {
      return JSON.parse('null');
    }
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (timedOut) {
      throw new ApiError(
        'The court took too long to respond. Please try again.',
        408,
        'timeout'
      );
    }
    if (error instanceof SyntaxError) {
      throw new ApiError(
        'The court sent an unreadable response. Please try again.',
        502,
        'bad_response'
      );
    }
    throw new ApiError(
      'Could not reach the court. Check your connection and try again.',
      0,
      'network_error'
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function getInit(): Promise<InitResponse> {
  return request<InitResponse>('GET', '/api/init');
}

export function getCase(): Promise<CaseView> {
  return request<CaseView>('GET', '/api/case');
}

export function submitCaption(
  body: SubmitCaptionRequest
): Promise<CaptionSubmitResponse> {
  return request<CaptionSubmitResponse>('POST', '/api/caption', body);
}

export function deleteCaption(): Promise<CaptionDeleteResponse> {
  return request<CaptionDeleteResponse>('DELETE', '/api/caption');
}

export function castVote(
  caseId: string,
  captionId: string,
  reaction: Reaction = 'W'
): Promise<VoteResponse> {
  return request<VoteResponse>('POST', '/api/vote', {
    caseId,
    captionId,
    reaction,
  });
}

export function getReplies(captionId: string): Promise<RepliesResponse> {
  return request<RepliesResponse>(
    'GET',
    `/api/replies?captionId=${encodeURIComponent(captionId)}`
  );
}

export function postReply(
  captionId: string,
  text: string,
  image?: SubmitImageInput,
  imageAlt?: string
): Promise<ReplyResponse> {
  const body: {
    captionId: string;
    text: string;
    image?: SubmitImageInput;
    imageAlt?: string;
  } = { captionId, text };
  if (image !== undefined) {
    body.image = image;
  }
  if (imageAlt !== undefined) {
    body.imageAlt = imageAlt;
  }
  return request<ReplyResponse>('POST', '/api/reply', body);
}

export function getGallery(value: {
  session?: string;
  date?: string;
  caseId?: string;
}): Promise<GalleryResponse> {
  const search = new URLSearchParams();
  if (value.session !== undefined) {
    search.set('session', value.session);
  } else if (value.date !== undefined) {
    search.set('date', value.date);
  } else if (value.caseId !== undefined) {
    search.set('caseId', value.caseId);
  }
  const query = search.toString();
  return request<GalleryResponse>(
    'GET',
    query.length > 0 ? `/api/gallery?${query}` : '/api/gallery'
  );
}

export function getVerdict(session: string): Promise<VerdictView> {
  return request<VerdictView>(
    'GET',
    `/api/verdict?session=${encodeURIComponent(session)}`
  );
}

export function getLeaderboard(
  board: 'daily' | 'weekly' | 'all'
): Promise<LeaderboardResponse> {
  return request<LeaderboardResponse>(
    'GET',
    `/api/leaderboard?board=${encodeURIComponent(board)}`
  );
}

export function getProfile(): Promise<ProfileResponse> {
  return request<ProfileResponse>('GET', '/api/profile');
}

export function getCertificates(): Promise<CertificatesResponse> {
  return request<CertificatesResponse>('GET', '/api/certificates');
}

export function reportCaption(
  captionId: string,
  reason: string
): Promise<ReportResponse> {
  return request<ReportResponse>('POST', '/api/report', {
    captionId,
    reason,
  });
}

export function shareResult(
  arg: ShareKind | ShareOptions,
  caseId?: string,
  channel?: 'reddit' | 'external'
): Promise<ShareResponse> {
  const body: ShareOptions =
    typeof arg === 'string' ? { kind: arg } : { ...arg };
  if (typeof arg === 'string') {
    if (caseId !== undefined) {
      body.caseId = caseId;
    }
    if (channel !== undefined) {
      body.channel = channel;
    }
  }
  return request<ShareResponse>('POST', '/api/share', body);
}

export function subscribe(): Promise<SubscribeResponse> {
  return request<SubscribeResponse>('POST', '/api/subscribe');
}

export function uploadExhibit(
  url: string,
  alt?: string
): Promise<ExhibitUploadResponse> {
  const body: ExhibitBody = { url };
  if (alt !== undefined) {
    body.alt = alt;
  }
  return request<ExhibitUploadResponse>(
    'POST',
    '/api/exhibit/upload',
    body,
    45_000
  );
}

export function uploadExhibitData(
  dataUrl: string,
  alt?: string
): Promise<ExhibitUploadResponse> {
  const body: ExhibitBody = { dataUrl };
  if (alt !== undefined) {
    body.alt = alt;
  }
  return request<ExhibitUploadResponse>(
    'POST',
    '/api/exhibit/upload',
    body,
    45_000
  );
}

export function resolveRedditPost(
  url: string
): Promise<ExhibitUploadResponse> {
  return request<ExhibitUploadResponse>(
    'POST',
    '/api/resolve-post',
    { url },
    30_000
  );
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('GET', '/api/health');
}

export function trackFunnel(event: FunnelEvent): void {
  void fetch('/api/funnel', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
  })
    .then((response) => response.text())
    .catch(() => undefined);
}

const DATA_IMAGE_PREFIX = /^data:image\/(?:png|jpeg|webp|gif);base64,/i;
const MAX_DATA_IMAGE_LENGTH = 30 * 1024 * 1024;

function isSafeDataImage(path: string): boolean {
  if (!DATA_IMAGE_PREFIX.test(path)) {
    return false;
  }
  if (path.length > MAX_DATA_IMAGE_LENGTH) {
    return false;
  }
  const commaIndex = path.indexOf(',');
  return commaIndex !== -1 && commaIndex < path.length - 1;
}

export function exhibitUrl(path?: string): string | undefined {
  if (path === undefined || path.length === 0) {
    return undefined;
  }
  if (path.startsWith('/exhibits/')) {
    return path;
  }
  if (isSafeDataImage(path)) {
    return path;
  }

  let parsed: URL;
  try {
    parsed = new URL(path);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:') {
    return undefined;
  }

  const host = parsed.hostname.toLowerCase();
  const isRedditHost =
    host === 'reddit.com' ||
    host.endsWith('.reddit.com') ||
    host === 'redd.it' ||
    host.endsWith('.redd.it') ||
    host === 'redditmedia.com' ||
    host.endsWith('.redditmedia.com');

  return isRedditHost ? path : undefined;
}