import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import type { ProfileLinkId, ProfileLinks } from '../../../lib/types';
import { PROFILE_LINK_FIELDS } from '../../../lib/links';
import { copyText } from '../../../lib/clipboard';
import { Card, InlineError, SectionLabel, cn } from './ui';

interface ProfileLinksBarProps {
  links: ProfileLinks;
}

export default function ProfileLinksBar({ links }: ProfileLinksBarProps) {
  const [copiedId, setCopiedId] = useState<ProfileLinkId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const saved = PROFILE_LINK_FIELDS.filter((field) => Boolean(links[field.id]));
  if (saved.length === 0) return null;

  async function handleCopy(id: ProfileLinkId, url: string) {
    setError(null);
    try {
      await copyText(url);
      setCopiedId(id);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError('Could not copy the link. Use the arrow button to open it instead.');
    }
  }

  return (
    <Card className="py-3">
      <div className="flex items-center justify-between gap-3">
        <SectionLabel>Quick links</SectionLabel>
        <span className="text-[10px] text-muted">Click a tab to copy</span>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {saved.map((field) => {
          const url = links[field.id];
          const copied = copiedId === field.id;
          return (
            <div key={field.id} className="inline-flex border border-line bg-paper/50">
              <button
                type="button"
                onClick={() => void handleCopy(field.id, url)}
                title={`${copied ? 'Copied' : 'Copy'} ${url}`}
                aria-label={`Copy ${field.label} link`}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 px-2.5 text-xs font-medium transition-colors',
                  copied ? 'bg-accent text-white' : 'text-ink hover:bg-card',
                )}
              >
                {copied ? (
                  <Check className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3 text-muted" aria-hidden="true" />
                )}
                {field.label}
                {copied && <span className="text-[10px] font-normal">Copied</span>}
              </button>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                title={`Open ${field.label}`}
                aria-label={`Open ${field.label} link`}
                className="inline-flex h-7 w-7 items-center justify-center border-l border-line text-muted transition-colors hover:bg-card hover:text-ink"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          );
        })}
      </div>

      {error && <InlineError>{error}</InlineError>}
    </Card>
  );
}
