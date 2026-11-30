import { describe, expect, it } from 'vitest';
import {
  ProviderError,
  backoffSeconds,
  errorForStatus,
  errorMessage,
  humanWait,
  parseRetryAfter,
  rateLimitMessage,
} from './errors';

describe('parseRetryAfter', () => {
  it('reads seconds', () => {
    expect(parseRetryAfter('7')).toBe(7);
  });

  it('reads an HTTP date', () => {
    const now = Date.parse('2026-11-30T10:00:00Z');
    expect(parseRetryAfter('Mon, 30 Nov 2026 10:01:30 GMT', now)).toBe(90);
  });

  it('ignores junk', () => {
    expect(parseRetryAfter('soon')).toBeNull();
    expect(parseRetryAfter(null)).toBeNull();
  });
});

describe('backoffSeconds', () => {
  it('honours Retry-After', () => {
    expect(backoffSeconds(0, 12)).toBe(12);
  });

  it('grows with attempts and stays capped', () => {
    expect(backoffSeconds(0)).toBeGreaterThanOrEqual(1);
    expect(backoffSeconds(9)).toBeLessThanOrEqual(21);
  });
});

describe('friendly messages', () => {
  it('formats waits', () => {
    expect(humanWait(30)).toBe('30 seconds');
    expect(humanWait(1)).toBe('1 second');
    expect(humanWait(90)).toBe('about 2 minutes');
  });

  it('keeps the requested 429 wording', () => {
    expect(rateLimitMessage()).toBe('Rate limit reached. Try again in a minute.');
    expect(rateLimitMessage(90)).toBe('Rate limit reached. Try again in about 2 minutes.');
  });

  it('maps statuses to actionable errors', () => {
    expect(errorForStatus(401, '{"error":{"message":"bad key"}}').kind).toBe('auth');
    expect(errorForStatus(404, '').kind).toBe('not_found');
    expect(errorForStatus(503, '').kind).toBe('server');
    expect(errorForStatus(429, '', 120).retryAfterSeconds).toBe(120);
  });
});

describe('errorMessage', () => {
  it('unwraps ProviderError', () => {
    expect(errorMessage(new ProviderError('network', 'No network.'))).toBe('No network.');
    expect(errorMessage(new Error('plain'))).toBe('plain');
    expect(errorMessage(null)).toBe('Something went wrong. Try again.');
  });
});
