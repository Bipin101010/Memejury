import type { Context } from 'hono';

export type ApiErrorBody = {
  status: 'error';
  message: string;
  code?: string;
};

export class ApiFailure extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = 'ApiFailure';
    this.status = status;
    this.code = code;
  }
}

export function fail(message: string, status = 400, code?: string): ApiFailure {
  return new ApiFailure(message, status, code);
}

export function isApiFailure(error: unknown): error is ApiFailure {
  return error instanceof ApiFailure;
}

export function jsonError(c: Context, error: unknown): Response {
  void c;
  const failure = isApiFailure(error)
    ? error
    : fail('Something went wrong in the court.', 500, 'internal_error');
  const body: ApiErrorBody = {
    status: 'error',
    message: failure.message,
  };
  if (failure.code !== undefined) {
    body.code = failure.code;
  }
  return new Response(JSON.stringify(body), {
    status: failure.status,
    headers: { 'Content-Type': 'application/json' },
  });
}
