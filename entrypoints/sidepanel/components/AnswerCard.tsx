import { useEffect, useState } from 'react';
import type { Answer } from '../../../lib/types';
import { copyText } from '../../../lib/clipboard';
import { Button, Card, InlineError, Pill, SectionLabel, Spinner } from './ui';

interface AnswerCardProps {
  answer: Answer | null;
  loadingLabel: string | null;
  error: string | null;
  canRetry: boolean;
  onClear: () => void;
  onRetry: () => void;
}

export default function AnswerCard({
  answer,
  loadingLabel,
  error,
  canRetry,
  onClear,
  onRetry,
}: AnswerCardProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!answer) return;
    setCopyError(null);
    try {
      await copyText(answer.text);
      setCopied(true);
    } catch {
      setCopyError('Could not copy automatically. Select the text and copy it manually.');
    }
  }

  if (error) {
    return (
      <Card className="border-warm/30">
        <div className="min-w-0 flex-1">
          <SectionLabel>Couldn’t get an answer</SectionLabel>
          <p className="mt-1 text-sm leading-relaxed text-ink">{error}</p>
          {canRetry && (
            <Button size="sm" className="mt-3" onClick={onRetry}>
              Try again
            </Button>
          )}
        </div>
      </Card>
    );
  }

  if (loadingLabel) {
    return (
      <Card aria-live="polite">
        <div className="flex items-center justify-between gap-3">
          <SectionLabel>{loadingLabel}</SectionLabel>
          <Spinner />
        </div>
        <div className="mt-3 space-y-2" aria-hidden="true">
          <div className="h-3 w-11/12 animate-pulse bg-line/70" />
          <div className="h-3 w-10/12 animate-pulse bg-line/60" />
          <div className="h-3 w-9/12 animate-pulse bg-line/50" />
          <div className="h-3 w-7/12 animate-pulse bg-line/40" />
        </div>
        <p className="mt-3 text-xs text-muted">
          Reading only the captured posting and your CV. This can take a few seconds.
        </p>
      </Card>
    );
  }

  if (!answer) {
    return (
      <Card className="border-dashed bg-paper/40">
        <div>
          <SectionLabel>Answer</SectionLabel>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Pick a quick suggestion or ask a question above. Answers appear here.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div>
          <SectionLabel>{answer.label}</SectionLabel>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <Pill tone="accent">{answer.model}</Pill>
            <span>
              {new Date(answer.createdAt).toLocaleTimeString(undefined, {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={onClear} title="Clear answer">
            Clear
          </Button>
          <Button size="sm" variant={copied ? 'primary' : 'secondary'} onClick={handleCopy}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>

      <div className="mt-3 whitespace-pre-wrap break-words border border-line bg-paper/40 p-3 text-[13px] leading-relaxed text-ink">
        {answer.text}
      </div>

      {copyError && <InlineError>{copyError}</InlineError>}

      <p className="mt-2.5 text-[10px] leading-relaxed text-muted">
        No form was filled or submitted. Check every fact before you send it.
      </p>
    </Card>
  );
}
