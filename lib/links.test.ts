import { describe, expect, it } from 'vitest';
import { emptyProfileLinks, normalizeProfileLinks, validateProfileLinks } from './links';

describe('validateProfileLinks', () => {
  it('allows empty links', () => {
    const result = validateProfileLinks(emptyProfileLinks());
    expect(result.error).toBeNull();
    expect(result.links).toEqual(emptyProfileLinks());
  });

  it('adds https:// when the scheme is omitted', () => {
    const result = validateProfileLinks({
      linkedin: 'linkedin.com/in/ada',
      github: ' github.com/ada ',
      portfolio: 'ada.dev',
    });
    expect(result.error).toBeNull();
    expect(result.links).toEqual({
      linkedin: 'https://linkedin.com/in/ada',
      github: 'https://github.com/ada',
      portfolio: 'https://ada.dev/',
    });
  });

  it('keeps valid http and https URLs', () => {
    const result = validateProfileLinks({
      linkedin: 'https://www.linkedin.com/in/ada/',
      github: 'http://github.com/ada',
      portfolio: 'https://ada.dev/work?ref=cv',
    });
    expect(result.error).toBeNull();
    expect(result.links.linkedin).toBe('https://www.linkedin.com/in/ada/');
    expect(result.links.github).toBe('http://github.com/ada');
    expect(result.links.portfolio).toBe('https://ada.dev/work?ref=cv');
  });

  it('rejects unsafe schemes', () => {
    const result = validateProfileLinks({
      linkedin: 'javascript:alert(1)',
      github: '',
      portfolio: '',
    });
    expect(result.error).toBe('LinkedIn link must start with http:// or https://.');
  });

  it('reports the field with an invalid URL', () => {
    const result = validateProfileLinks({
      linkedin: '',
      github: '',
      portfolio: 'not a url with spaces',
    });
    expect(result.error).toBe('Portfolio link is not a valid URL.');
  });
});

describe('normalizeProfileLinks', () => {
  it('returns empty links for missing or malformed values', () => {
    expect(normalizeProfileLinks(undefined)).toEqual(emptyProfileLinks());
    expect(normalizeProfileLinks('nope')).toEqual(emptyProfileLinks());
  });

  it('drops invalid stored links but keeps valid ones', () => {
    expect(
      normalizeProfileLinks({
        linkedin: 'https://www.linkedin.com/in/ada',
        github: 'not a url with spaces',
        portfolio: 42,
      }),
    ).toEqual({
      linkedin: 'https://www.linkedin.com/in/ada',
      github: '',
      portfolio: '',
    });
  });
});
