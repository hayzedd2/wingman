/**
 * Chrome match patterns do not support ports, so localhost gets two patterns.
 * Returns null when the base URL is not a valid http(s) URL (for example, the
 * Cloudflare placeholder still contains <ACCOUNT_ID>).
 */
export function originPatternFromUrl(baseUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(baseUrl.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.toLowerCase();
  if (host === 'localhost') return 'http://localhost/*';
  if (host === '127.0.0.1') return 'http://127.0.0.1/*';
  return `${url.protocol}//${host}/*`;
}

export async function hasApiPermission(baseUrl: string): Promise<boolean> {
  const origin = originPatternFromUrl(baseUrl);
  if (!origin) return false;
  try {
    return await chrome.permissions.contains({ origins: [origin] });
  } catch {
    return false;
  }
}

export async function requestApiPermission(baseUrl: string): Promise<boolean> {
  const origin = originPatternFromUrl(baseUrl);
  if (!origin) return false;
  try {
    return await chrome.permissions.request({ origins: [origin] });
  } catch {
    return false;
  }
}

export function friendlyOrigin(baseUrl: string): string {
  const origin = originPatternFromUrl(baseUrl);
  return origin ? origin.replace(/\/\*$/, '') : 'the provider';
}
