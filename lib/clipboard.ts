/**
 * Writes both rich HTML and a plain-text fallback. Rich editors (docs, email)
 * keep the formatting; plain textareas get readable text without markdown
 * asterisks. Falls back to copyText when ClipboardItem is unavailable.
 */
export async function copyRichText(html: string, plain: string): Promise<void> {
  const ClipboardItemCtor = globalThis.ClipboardItem;
  if (navigator.clipboard?.write && ClipboardItemCtor) {
    try {
      await navigator.clipboard.write([
        new ClipboardItemCtor({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ]);
      return;
    } catch {
      // Fall back to plain text below.
    }
  }
  await copyText(plain);
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to the legacy path; the panel may not be focused.
    }
  }

  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    const copied = document.execCommand('copy');
    if (!copied) throw new Error('Copy failed');
  } finally {
    area.remove();
  }
}
