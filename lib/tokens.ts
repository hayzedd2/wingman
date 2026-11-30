/** Rough character-based token estimate. Good enough for budget warnings. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Keeps the beginning and end of long text. Job descriptions often put the
 * important bits (role, requirements, benefits) at both ends, so keeping only
 * the head can silently drop visa or salary details.
 */
export function trimText(text: string, maxChars: number): string {
  const normalized = text.trim();
  if (normalized.length <= maxChars) return normalized;

  const marker = '\n\n[... middle trimmed to save tokens ...]\n\n';
  if (maxChars <= marker.length + 20) return normalized.slice(0, Math.max(0, maxChars));
  const budget = Math.max(0, maxChars - marker.length);
  const headLength = Math.ceil(budget * 0.7);
  const tailLength = budget - headLength;

  const head = normalized.slice(0, headLength).replace(/\s+\S*$/, '').trimEnd();
  const tail = normalized.slice(-tailLength).replace(/^\S*\s+/, '').trimStart();
  return `${head}${marker}${tail}`;
}

export function capText(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars).trimEnd()}…`;
}

export function previewText(text: string, maxChars = 220): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length <= maxChars ? oneLine : `${oneLine.slice(0, maxChars).trimEnd()}…`;
}
