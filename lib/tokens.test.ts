import { describe, expect, it } from 'vitest';
import { cleanText, estimateTokens, previewText, trimText } from './tokens';

describe('cleanText', () => {
  it('normalises line endings, spaces, and invisible characters', () => {
    expect(cleanText('  Hello\r\nworld\u00a0\u200b  again \n\n\n end  ')).toBe(
      'Hello\nworld again\n\nend',
    );
  });
});

describe('trimText', () => {
  const long = `START ${'middle '.repeat(2000)} END`;

  it('leaves short text alone', () => {
    expect(trimText('short', 100)).toBe('short');
  });

  it('keeps the beginning and end of long text', () => {
    const result = trimText(long, 400);
    expect(result.length).toBeLessThanOrEqual(400);
    expect(result.startsWith('START')).toBe(true);
    expect(result.endsWith('END')).toBe(true);
    expect(result).toContain('middle trimmed');
  });

  it('never exceeds a tiny budget', () => {
    expect(trimText(long, 10).length).toBeLessThanOrEqual(10);
  });
});

describe('estimateTokens', () => {
  it('uses roughly four characters per token', () => {
    expect(estimateTokens('12345678')).toBe(2);
  });
});

describe('previewText', () => {
  it('collapses whitespace and adds an ellipsis', () => {
    expect(previewText('one\n\n two   three', 9)).toBe('one two t…');
  });
});
