import { cleanText } from './tokens';
import type { CvRecord } from './types';

export const CV_ACCEPT = '.pdf,.txt,.md,text/plain,application/pdf';
const MAX_CV_BYTES = 15 * 1024 * 1024;
const MAX_CV_CHARS = 200_000;
const MAX_PDF_PAGES = 100;

export function normalizeCvText(text: string): string {
  const dehyphenated = text
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    // Re-join words split across lines by PDF layout ("leader-\nship").
    .replace(/([A-Za-z])-\n([a-z])/g, '$1$2');
  return cleanText(dehyphenated).slice(0, MAX_CV_CHARS);
}

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  let pdf: Awaited<typeof loadingTask.promise> | null = null;

  try {
    pdf = await loadingTask.promise;
    const pageCount = Math.min(pdf.numPages, MAX_PDF_PAGES);
    const pages: string[] = [];

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      let line = '';
      const lines: string[] = [];

      for (const item of content.items) {
        if (!('str' in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = '';
        } else {
          line += ' ';
        }
      }
      if (line.trim()) lines.push(line);
      pages.push(lines.join('\n'));
      page.cleanup();
    }
    return pages.join('\n\n');
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'PasswordException') {
      throw new Error('This PDF is password-protected. Remove the password and upload it again.');
    }
    throw new Error('Could not read this PDF. Try exporting it as text, or upload a .txt file.');
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}

export function isSupportedCvFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    file.type === 'application/pdf' ||
    file.type === 'text/plain' ||
    name.endsWith('.pdf') ||
    name.endsWith('.txt') ||
    name.endsWith('.md')
  );
}

export async function parseCvFile(file: File): Promise<CvRecord> {
  if (!isSupportedCvFile(file)) {
    throw new Error('Upload a PDF, .txt, or .md file.');
  }
  if (file.size > MAX_CV_BYTES) {
    throw new Error('That file is larger than 15 MB. Upload a smaller CV.');
  }

  const name = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || name.endsWith('.pdf');
  const raw = isPdf ? await extractPdfText(file) : await file.text();
  const text = normalizeCvText(raw);

  if (text.length < 40) {
    throw new Error(
      isPdf
        ? 'No selectable text was found in this PDF. It may be a scan; export a text-based PDF or upload a .txt file.'
        : 'That file looks empty. Upload a CV with selectable text.',
    );
  }

  return {
    fileName: file.name,
    text,
    charCount: text.length,
    updatedAt: Date.now(),
    source: isPdf ? 'pdf' : 'text',
  };
}
