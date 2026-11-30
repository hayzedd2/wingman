import { cleanText } from './tokens';
import type { JobSnapshot } from './types';

export interface PageSnapshot {
  html: string;
  url: string;
  selection: string;
  pageTitle: string;
}

export interface ExtractionMeta {
  url: string;
  pageTitle?: string;
  selection?: string;
}

interface RawJobPosting {
  title?: unknown;
  description?: unknown;
  hiringOrganization?: unknown;
}

const MAX_DESCRIPTION_CHARS = 12_000;
const MAX_SELECTION_CHARS = 2_000;

/**
 * Runs inside the job page through chrome.scripting.executeScript. It must stay
 * self-contained: no imports and no references to outer variables, because
 * Chrome serializes the function before injecting it.
 */
export function capturePageSnapshot(): PageSnapshot {
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('script').forEach((node) => {
    const type = (node.getAttribute('type') || '').toLowerCase();
    if (type !== 'application/ld+json') node.remove();
  });
  clone
    .querySelectorAll('style, noscript, svg, iframe, canvas, video, audio, link')
    .forEach((node) => node.remove());

  return {
    html: clone.outerHTML,
    url: location.href,
    selection: (window.getSelection()?.toString() ?? '').slice(0, 3000),
    pageTitle: document.title,
  };
}

export function findJobPosting(data: unknown, depth = 0): RawJobPosting | null {
  if (!data || depth > 8) return null;

  if (Array.isArray(data)) {
    for (const item of data) {
      const found = findJobPosting(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  if (typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const type = record['@type'];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((item) => typeof item === 'string' && item.toLowerCase() === 'jobposting')) {
    return record as RawJobPosting;
  }

  for (const key of ['@graph', 'mainEntity', 'itemListElement', 'item']) {
    if (key in record) {
      const found = findJobPosting(record[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function readJsonLd(doc: Document): RawJobPosting | null {
  const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'));
  for (const script of scripts) {
    const raw = script.textContent?.trim();
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      const posting = findJobPosting(parsed);
      if (posting) return posting;
    } catch {
      // A malformed block should not stop us from trying the next one.
    }
  }
  return null;
}

export function elementText(element: Element): string {
  const doc = element.ownerDocument;
  const clone = element.cloneNode(true) as Element;
  clone
    .querySelectorAll('script, style, noscript, svg, iframe, canvas, form, button, input, select')
    .forEach((node) => node.remove());
  clone.querySelectorAll('br').forEach((node) => node.replaceWith(doc.createTextNode('\n')));
  clone.querySelectorAll('li').forEach((node) => {
    node.insertBefore(doc.createTextNode('- '), node.firstChild);
  });
  clone
    .querySelectorAll('p, div, section, article, li, h1, h2, h3, h4, h5, h6, tr, ul, ol, blockquote')
    .forEach((node) => node.append(doc.createTextNode('\n')));
  return cleanText(clone.textContent ?? '');
}

export function htmlToText(html: string): string {
  if (!html) return '';
  if (!/[<&]/.test(html)) return cleanText(html);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return elementText(doc.body);
}

function metaContent(doc: Document, names: string[]): string {
  for (const name of names) {
    const element =
      doc.querySelector(`meta[property="${name}"]`) ||
      doc.querySelector(`meta[name="${name}"]`) ||
      doc.querySelector(`meta[itemprop="${name}"]`);
    const content = element?.getAttribute('content')?.trim();
    if (content) return cleanText(content);
  }
  return '';
}

function firstText(doc: Document, selectors: string[]): string {
  for (const selector of selectors) {
    const element = doc.querySelector(selector);
    if (!element) continue;
    const text = elementText(element);
    if (text.length >= 2 && text.length <= 220) return text;
  }
  return '';
}

function organizationName(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return cleanText(value).slice(0, 160);
  if (Array.isArray(value)) return organizationName(value[0]);
  if (typeof value === 'object') {
    const name = (value as { name?: unknown }).name;
    if (typeof name === 'string') return cleanText(name).slice(0, 160);
  }
  return '';
}

function descriptionFromPage(doc: Document): string {
  const jsonLd = readJsonLd(doc);
  let jsonText = '';
  if (jsonLd && typeof jsonLd.description === 'string') {
    jsonText = htmlToText(jsonLd.description);
    if (jsonText.length >= 250) return jsonText;
  }

  const selectors = [
    '[class*="job-content" i]',
    '[id*="job-content" i]',
    '[class*="jobContent" i]',
    '[id*="jobContent" i]',
    '[class*="job-description" i]',
    '[id*="job-description" i]',
    '[data-testid*="job-description" i]',
    '[data-testid*="description" i]',
    '[class*="jobDescription" i]',
    '[id*="jobDescription" i]',
    '[class*="job-details" i]',
    '[id*="job-details" i]',
    '[class*="job_details" i]',
    '[class*="job_description" i]',
    '[class*="description__text" i]',
    '[class*="show-more-less-html" i]',
    '[class*="posting" i]',
    '[class*="entry-content" i]',
    '[class*="post-content" i]',
    '[class*="post_content" i]',
    'article',
    'main',
    '[role="main"]',
    '#content',
    '.content',
  ];

  let best = '';
  for (const selector of selectors) {
    for (const element of Array.from(doc.querySelectorAll(selector))) {
      const text = elementText(element);
      if (text.length > best.length && text.length <= 80_000) best = text;
    }
  }

  if (best.length >= 200) return best;

  if (jsonText.length >= 40 && jsonText.length >= best.length) {
    return jsonText;
  }

  if (doc.body) {
    const clone = doc.body.cloneNode(true) as Element;
    clone
      .querySelectorAll(
        'nav, footer, aside, header, script, style, noscript, svg, iframe, form, [aria-hidden="true"], [class*="nav" i], [class*="menu" i], [class*="footer" i]',
      )
      .forEach((node) => node.remove());
    const text = elementText(clone);
    if (text.length > best.length) best = text;
  }

  if (best.length >= 200) return best;

  const meta = metaContent(doc, ['og:description', 'description', 'twitter:description']);

  if (meta.length > best.length) {
    return meta;
  }

  return best || jsonText || meta;
}

function cleanTitle(value: string): string {
  const text = cleanText(value);
  if (text.length <= 160) return text;
  return `${text.slice(0, 157).trimEnd()}…`;
}

export function extractJobFromHtml(html: string, meta: ExtractionMeta): JobSnapshot {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const jsonLd = readJsonLd(doc);

  const jsonTitle = typeof jsonLd?.title === 'string' ? cleanText(jsonLd.title) : '';
  const heading = firstText(doc, ['h1', '[data-testid*="job-title" i]', '[class*="job-title" i]']);
  const title = cleanTitle(
    jsonTitle || heading || metaContent(doc, ['og:title', 'twitter:title']) || meta.pageTitle || '',
  );

  const company = organizationName(jsonLd?.hiringOrganization)
    || metaContent(doc, ['og:site_name'])
    || firstText(doc, [
      '[data-testid*="company" i]',
      '[class*="company-name" i]',
      '[class*="companyName" i]',
      '[class*="employer" i]',
      '[itemprop="hiringOrganization"]',
    ])
    || metaContent(doc, ['author']);

  const description = descriptionFromPage(doc).slice(0, MAX_DESCRIPTION_CHARS);
  const selection = cleanText(meta.selection ?? '').slice(0, MAX_SELECTION_CHARS);

  return {
    url: meta.url,
    pageTitle: meta.pageTitle || title,
    title,
    company,
    description,
    selection,
    capturedAt: Date.now(),
  };
}

export function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return false;
  return (
    /^(chrome|edge|brave|opera|about|devtools|view-source):/i.test(url) ||
    url.startsWith('chrome-extension://') ||
    /^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i.test(url)
  );
}

export async function getActiveTab(): Promise<chrome.tabs.Tab> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('No active tab found. Open a job posting and try again.');
  return tab;
}

export async function captureActiveJob(): Promise<JobSnapshot> {
  const tab = await getActiveTab();
  const tabId = tab.id;
  if (!tabId) throw new Error('No active tab found. Open a job posting and try again.');

  if (isRestrictedUrl(tab.url)) {
    throw new Error("Chrome doesn't allow extensions to read this page.");
  }

  let snapshot: PageSnapshot | undefined;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: capturePageSnapshot,
    });
    snapshot = results[0]?.result as PageSnapshot | undefined;
  } catch (error) {
    console.error('Could not read the job page', error);
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Chrome blocked access to this page: ${detail}. If this is a local file or Chrome internal page, extensions cannot read it.`,
    );
  }

  if (!snapshot?.html) {
    throw new Error('Could not read this page. Try refreshing the job posting and capture again.');
  }

  return extractJobFromHtml(snapshot.html, {
    url: snapshot.url,
    pageTitle: snapshot.pageTitle,
    selection: snapshot.selection,
  });
}
