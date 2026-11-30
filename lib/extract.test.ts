import { describe, expect, it } from 'vitest';
import { extractJobFromHtml, findJobPosting, isRestrictedUrl } from './extract';

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'JobPosting',
  title: 'Frontend Engineer',
  hiringOrganization: { '@type': 'Organization', name: 'Acme Labs' },
  description:
    '<p>Build the design system.</p><ul><li>React and TypeScript</li><li>Visa sponsorship available</li></ul>',
};

function page(body: string, head = ''): string {
  return `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
}

describe('findJobPosting', () => {
  it('finds a JobPosting nested in @graph', () => {
    const found = findJobPosting({
      '@context': 'https://schema.org',
      '@graph': [{ '@type': 'WebSite' }, { '@type': ['JobPosting'], title: 'Nested' }],
    });
    expect(found?.title).toBe('Nested');
  });

  it('returns null for unrelated data', () => {
    expect(findJobPosting({ '@type': 'Organization', name: 'Acme' })).toBeNull();
  });
});

describe('extractJobFromHtml', () => {
  it('prefers JSON-LD and converts its HTML description to text', () => {
    const html = page(
      '<h1>Wrong heading</h1><div class="job-description">Noise</div>',
      `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`,
    );
    const job = extractJobFromHtml(html, {
      url: 'https://example.com/job/1',
      pageTitle: 'Frontend Engineer at Acme Labs',
      selection: 'Do you sponsor visas?',
    });

    expect(job.title).toBe('Frontend Engineer');
    expect(job.company).toBe('Acme Labs');
    expect(job.description).toContain('Build the design system.');
    expect(job.description).toContain('- React and TypeScript');
    expect(job.selection).toBe('Do you sponsor visas?');
    expect(job.url).toBe('https://example.com/job/1');
  });

  it('falls back to the largest job-description container', () => {
    const longText = 'Responsibility '.repeat(30);
    const html = page(`
      <nav>Home About</nav>
      <h1>Backend Engineer</h1>
      <div class="job-description"><p>${longText}</p><p>Salary: $100k</p></div>
      <footer>Cookies</footer>
    `);
    const job = extractJobFromHtml(html, { url: 'https://example.com/job/2' });

    expect(job.title).toBe('Backend Engineer');
    expect(job.description).toContain('Salary: $100k');
    expect(job.description).not.toContain('Cookies');
  });

  it('uses meta tags when the page has no structured data', () => {
    const html = page(
      '<h1>Product Designer</h1>',
      '<meta property="og:site_name" content="Design Co"><meta name="description" content="A long enough description of the product design role that should be kept as the fallback text for this posting.">',
    );
    const job = extractJobFromHtml(html, { url: 'https://example.com/job/3' });
    expect(job.company).toBe('Design Co');
    expect(job.description).toContain('product design role');
  });

  it('prefers full DOM content over a short meta description snippet', () => {
    const fullJob = 'Today Digital is looking for a Graduate Front-End Web Developer. '.repeat(10);
    const html = page(
      `<h1>Graduate Front-End Web Developer</h1>
       <div class="job-content"><p>${fullJob}</p></div>`,
      '<meta name="description" content="Graduate email marketing job in Manchester. Full-time, in-office role with HubSpot and Apollo.io training, private healthcare and a 4-day work week.">',
    );
    const job = extractJobFromHtml(html, { url: 'https://todaydigital.com/job/graduate-front-end-web-developer/' });
    expect(job.description).toContain('Graduate Front-End Web Developer');
    expect(job.description).not.toContain('email marketing');
  });

  it('caps a huge description', () => {
    const html = page(`<div class="job-description">${'x'.repeat(30_000)}</div>`);
    const job = extractJobFromHtml(html, { url: 'https://example.com/job/4' });
    expect(job.description.length).toBeLessThanOrEqual(12_000);
  });
});

describe('isRestrictedUrl', () => {
  it('blocks browser pages', () => {
    expect(isRestrictedUrl('chrome://extensions')).toBe(true);
    expect(isRestrictedUrl('https://chromewebstore.google.com/detail/x')).toBe(true);
    expect(isRestrictedUrl('https://example.com/job')).toBe(false);
  });
});
