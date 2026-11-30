export type ProviderErrorKind =
  | 'rate_limit'
  | 'auth'
  | 'not_found'
  | 'bad_request'
  | 'server'
  | 'network'
  | 'timeout'
  | 'bad_response'
  | 'aborted'
  | 'permission'
  | 'config'
  | 'unknown';

export interface ProviderDebugInfo {
  url?: string;
  model?: string;
  status?: number;
  responseBody?: string;
  requestBody?: string;
}

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly status?: number;
  readonly retryAfterSeconds?: number;
  readonly detail?: string;
  readonly debugInfo?: ProviderDebugInfo;

  constructor(
    kind: ProviderErrorKind,
    message: string,
    options: {
      status?: number;
      retryAfterSeconds?: number;
      detail?: string;
      cause?: unknown;
      debugInfo?: ProviderDebugInfo;
    } = {},
  ) {
    super(message);
    this.name = 'ProviderError';
    this.kind = kind;
    this.status = options.status;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.detail = options.detail;
    this.debugInfo = options.debugInfo;
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

/** Reads Retry-After as seconds or an HTTP date. Returns null if unusable. */
export function parseRetryAfter(header: string | null, now = Date.now()): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Math.max(0, Math.ceil(Number(trimmed)));
  }

  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

/**
 * Exponential backoff with jitter. A server-provided Retry-After always wins,
 * because retrying sooner usually just burns another request.
 */
export function backoffSeconds(attempt: number, retryAfterSeconds?: number | null): number {
  if (retryAfterSeconds != null) return Math.max(1, Math.ceil(retryAfterSeconds));
  const base = Math.min(20, 2 ** Math.max(0, attempt));
  const jitter = Math.random() * 0.6;
  return Math.max(1, Math.round((base + jitter) * 10) / 10);
}

export function humanWait(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.ceil(seconds / 60);
  return `about ${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function rateLimitMessage(seconds?: number | null): string {
  if (seconds && seconds > 0) {
    return `Rate limit reached. Try again in ${humanWait(seconds)}.`;
  }
  return 'Rate limit reached. Try again in a minute.';
}

function detailFromBody(body: string): string {
  if (!body) return '';
  const trimmed = body.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { message?: unknown } | string;
      message?: unknown;
      errors?: unknown;
    };
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.error === 'string') return parsed.error.slice(0, 300);
      if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
        return parsed.error.message.slice(0, 300);
      }
      if (typeof parsed.message === 'string') return parsed.message.slice(0, 300);
      if (Array.isArray(parsed.errors) && parsed.errors.length) {
        return JSON.stringify(parsed.errors[0]).slice(0, 300);
      }
    }
  } catch {
    // Not JSON: fall through to the raw text.
  }
  return trimmed.replace(/\s+/g, ' ').slice(0, 300);
}

export function errorForStatus(
  status: number,
  body: string,
  retryAfterSeconds?: number | null,
  debugInfo?: ProviderDebugInfo,
): ProviderError {
  const detail = detailFromBody(body);
  const withDetail = (message: string) => (detail ? `${message} (${detail})` : message);

  if (status === 401 || status === 403) {
    return new ProviderError('auth', withDetail('The API key was rejected. Check the key in Settings.'), {
      status,
      detail,
      debugInfo,
    });
  }
  if (status === 404) {
    return new ProviderError(
      'not_found',
      withDetail('The endpoint or model was not found. Check the base URL and model name.'),
      { status, detail, debugInfo },
    );
  }
  if (status === 400 || status === 422) {
    return new ProviderError('bad_request', withDetail('The provider rejected the request.'), {
      status,
      detail,
      debugInfo,
    });
  }
  if (status === 429) {
    return new ProviderError('rate_limit', rateLimitMessage(retryAfterSeconds), {
      status,
      retryAfterSeconds: retryAfterSeconds ?? undefined,
      detail,
      debugInfo,
    });
  }
  if (status >= 500) {
    return new ProviderError(
      'server',
      withDetail('The provider is having trouble right now. Try again in a minute.'),
      { status, detail, debugInfo },
    );
  }
  return new ProviderError('unknown', withDetail(`The provider returned HTTP ${status}.`), {
    status,
    detail,
    debugInfo,
  });
}

export function errorMessage(error: unknown): string {
  if (error instanceof ProviderError) {
    if (error.kind === 'rate_limit' && error.retryAfterSeconds) {
      return rateLimitMessage(error.retryAfterSeconds);
    }
    return error.message;
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return 'Request cancelled.';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Try again.';
}
