import { useEffect, useRef, useState } from 'react';
import type { Answer, AppError } from '../../../lib/types';
import { copyRichText, copyText } from '../../../lib/clipboard';
import { renderedText } from '../../../lib/markdown';
import Markdown from './Markdown';
import { Button, Card, InlineError, Pill, SectionLabel, Spinner } from './ui';

interface AnswerCardProps {
  answer: Answer | null;
  loadingLabel: string | null;
  error: AppError | string | null;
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
  const [showDebug, setShowDebug] = useState(false);
  const [copiedDebug, setCopiedDebug] = useState(false);
  const answerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!answer) return;
    setCopyError(null);
    try {
      const element = answerRef.current;
      if (element) {
        await copyRichText(element.innerHTML, renderedText(element));
      } else {
        await copyText(answer.text);
      }
      setCopied(true);
    } catch {
      setCopyError('Could not copy automatically. Select the text and copy it manually.');
    }
  }

  const errObj: AppError | null = error
    ? typeof error === 'string'
      ? { message: error }
      : error
    : null;

  async function handleCopyDebug() {
    if (!errObj) return;
    const text = [
      `Error: ${errObj.message}`,
      errObj.detail ? `Detail: ${errObj.detail}` : '',
      errObj.debugInfo?.url ? `Endpoint: ${errObj.debugInfo.url}` : '',
      errObj.debugInfo?.model ? `Model: ${errObj.debugInfo.model}` : '',
      errObj.debugInfo?.status !== undefined ? `HTTP Status: ${errObj.debugInfo.status}` : '',
      errObj.debugInfo?.responseBody ? `Response Body:\n${errObj.debugInfo.responseBody}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    await copyText(text);
    setCopiedDebug(true);
    setTimeout(() => setCopiedDebug(false), 2000);
  }

  if (errObj) {
    const hasDebug = Boolean(errObj.debugInfo || errObj.detail);
    return (
      <Card className="border-warm/30">
        <div className="min-w-0 flex-1">
          <SectionLabel>Couldn’t get an answer</SectionLabel>
          <p className="mt-1 text-sm leading-relaxed text-ink">{errObj.message}</p>

          {hasDebug && (
            <div className="mt-2.5">
              <button
                type="button"
                onClick={() => setShowDebug((prev) => !prev)}
                className="text-xs font-medium text-accent hover:underline"
              >
                {showDebug ? 'Hide debug details ▲' : 'Show debug details ▼'}
              </button>

              {showDebug && (
                <div className="mt-2 border border-line bg-paper/60 p-2.5 text-xs">
                  <div className="mb-2 flex items-center justify-between gap-2 border-b border-line/60 pb-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                      Debug Details
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyDebug}
                      className="text-[11px] font-medium text-accent hover:underline"
                    >
                      {copiedDebug ? 'Copied log' : 'Copy log'}
                    </button>
                  </div>

                  {errObj.debugInfo?.url && (
                    <p className="break-all text-[11px] text-muted">
                      <span className="font-medium text-ink">Endpoint:</span> {errObj.debugInfo.url}
                    </p>
                  )}
                  {errObj.debugInfo?.model && (
                    <p className="mt-1 text-[11px] text-muted">
                      <span className="font-medium text-ink">Model:</span> {errObj.debugInfo.model}
                    </p>
                  )}
                  {errObj.debugInfo?.status !== undefined && (
                    <p className="mt-1 text-[11px] text-muted">
                      <span className="font-medium text-ink">HTTP Status:</span> {errObj.debugInfo.status}
                    </p>
                  )}
                  {errObj.debugInfo?.responseBody ? (
                    <div className="mt-2">
                      <p className="text-[10px] font-semibold uppercase text-muted">Raw Provider Response:</p>
                      <pre className="mt-1 max-h-44 overflow-y-auto border border-line bg-card p-2 text-[10px] font-mono leading-snug text-ink whitespace-pre-wrap break-all">
                        {errObj.debugInfo.responseBody}
                      </pre>
                    </div>
                  ) : errObj.detail ? (
                    <div className="mt-2">
                      <p className="text-[10px] font-semibold uppercase text-muted">Detail:</p>
                      <pre className="mt-1 max-h-44 overflow-y-auto border border-line bg-card p-2 text-[10px] font-mono leading-snug text-ink whitespace-pre-wrap break-all">
                        {errObj.detail}
                      </pre>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {canRetry && (
            <div className="mt-3">
              <Button size="sm" onClick={onRetry}>
                Try again
              </Button>
            </div>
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

      <Markdown
        text={answer.text}
        containerRef={answerRef}
        className="mt-3 border border-line bg-paper/40 p-3"
      />

      {copyError && <InlineError>{copyError}</InlineError>}

      <p className="mt-2.5 text-[10px] leading-relaxed text-muted">
        No form was filled or submitted. Check every fact before you send it.
      </p>
    </Card>
  );
}
