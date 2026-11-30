import { useRef, useState } from 'react';
import type { CvRecord } from '../../../lib/types';
import { CV_ACCEPT } from '../../../lib/cv';
import { Button, Card, InlineError, Pill, SectionLabel, Spinner, cn } from './ui';

interface CvCardProps {
  cv: CvRecord | null;
  busy: boolean;
  error: string | null;
  onFile: (file: File) => void;
  onRemove: () => void;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export default function CvCard({ cv, busy, error, onFile, onRemove }: CvCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function chooseFile(file: File | undefined) {
    if (!file) return;
    onFile(file);
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <SectionLabel>Your CV</SectionLabel>
          <p className="mt-1 text-sm text-muted">
            Stored on this device. Only trimmed text is sent to your provider.
          </p>
        </div>
        {cv && <Pill tone="accent">{cv.charCount.toLocaleString()} chars</Pill>}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={CV_ACCEPT}
        className="hidden"
        onChange={(event) => {
          chooseFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {cv ? (
        <div className="mt-3 border border-line bg-paper/60 p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink" title={cv.fileName}>
              {cv.fileName}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {cv.source === 'pdf' ? 'PDF' : 'Text'} · updated {formatDate(cv.updatedAt)}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
              Replace CV
            </Button>
            <Button size="sm" variant="ghost" onClick={onRemove} disabled={busy}>
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            chooseFile(event.dataTransfer.files?.[0]);
          }}
          disabled={busy}
          className={cn(
            'mt-3 flex w-full flex-col items-center justify-center border border-dashed px-4 py-6 text-center transition-colors',
            dragging
              ? 'border-accent bg-accent/10'
              : 'border-line bg-paper/50 hover:border-accent/50 hover:bg-paper',
          )}
        >
          {busy ? (
            <Spinner label="Reading your CV…" />
          ) : (
            <>
              <span className="text-sm font-medium text-ink">Upload a CV</span>
              <span className="mt-1 text-xs text-muted">PDF, .txt, or .md · up to 15 MB</span>
            </>
          )}
        </button>
      )}

      {error && <InlineError>{error}</InlineError>}

      <p className="mt-3 text-[11px] text-muted">
        Parsed text stays locally in <code className="border border-line bg-paper px-1">chrome.storage.local</code>.
      </p>
    </Card>
  );
}
