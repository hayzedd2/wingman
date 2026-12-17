import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy } from 'lucide-react';
import type { JobSnapshot } from '../../../lib/types';
import { copyText } from '../../../lib/clipboard';
import { Button, Card, InlineError, Pill, SectionLabel, Spinner, cn } from './ui';

interface JobCardProps {
  job: JobSnapshot | null;
  capturing: boolean;
  error: string | null;
  onRefresh: () => void;
  onUseSelection: (text: string) => void;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export default function JobCard({
  job,
  capturing,
  error,
  onRefresh,
  onUseSelection,
}: JobCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copiedDescription, setCopiedDescription] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (!copiedDescription) return;
    const timer = setTimeout(() => setCopiedDescription(false), 1800);
    return () => clearTimeout(timer);
  }, [copiedDescription]);

  async function handleCopyDescription() {
    if (!job?.description) return;
    setCopyError(null);
    try {
      await copyText(job.description);
      setCopiedDescription(true);
    } catch {
      setCopyError('Could not copy the description.');
    }
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <SectionLabel>Job posting</SectionLabel>
          <p className="mt-1 text-sm text-muted">
            Read from the active tab. Wingman never writes to the page.
          </p>
        </div>
        {job && <Pill>{hostOf(job.url)}</Pill>}
      </div>

      {job ? (
        <div className="mt-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold leading-snug text-ink">
              {job.title || 'Untitled posting'}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {job.company || 'Company not detected'} · captured{' '}
              {new Date(job.capturedAt).toLocaleTimeString(undefined, {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>

          {job.selection && (
            <div className="mt-3 border border-accent/20 bg-accent/5 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-dark">
                  Selected text
                </span>
                <button
                  type="button"
                  onClick={() => onUseSelection(job.selection)}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Use as question
                </button>
              </div>
              <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-ink/80">
                {job.selection}
              </p>
            </div>
          )}

          <div className="mt-3 border border-line bg-paper/50 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Description
              </p>
              {job.description && (
                <button
                  type="button"
                  onClick={() => void handleCopyDescription()}
                  title={copiedDescription ? 'Copied' : 'Copy description'}
                  aria-label="Copy job description"
                  className={cn(
                    'inline-flex items-center gap-1 text-[11px] font-medium transition-colors',
                    copiedDescription ? 'text-accent-dark' : 'text-accent hover:underline',
                  )}
                >
                  {copiedDescription ? (
                    <Check className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  {copiedDescription ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
            <div
              className={cn(
                'mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-ink/80',
                expanded ? 'max-h-72 overflow-y-auto pr-1' : 'line-clamp-4',
              )}
            >
              {job.description || 'No description was found on this page.'}
            </div>
            {job.description.length > 320 && (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
              >
                {expanded ? (
                  <>
                    Show less <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    Show full text <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  </>
                )}
              </button>
            )}
            {copyError && <p className="mt-2 text-[11px] text-warm">{copyError}</p>}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={onRefresh} disabled={capturing}>
              {capturing ? 'Reading page…' : 'Refresh page text'}
            </Button>
            <a
              href={job.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center border border-transparent px-2.5 text-xs font-medium text-muted hover:bg-black/5 hover:text-ink"
            >
              Open posting ↗
            </a>
          </div>
        </div>
      ) : (
        <div className="mt-3 border border-dashed border-line bg-paper/50 p-5 text-center">
          {capturing ? (
            <Spinner label="Reading the job page…" />
          ) : (
            <>
              <p className="text-sm font-medium text-ink">No job captured yet</p>
              <p className="mt-1 text-xs text-muted">
                Open a job posting in this tab, then capture its title, company, and description.
              </p>
              <Button size="sm" className="mt-3" onClick={onRefresh}>
                Capture this page
              </Button>
            </>
          )}
        </div>
      )}

      {error && <InlineError>{error}</InlineError>}
    </Card>
  );
}
