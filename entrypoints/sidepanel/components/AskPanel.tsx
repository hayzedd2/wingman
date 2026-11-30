import type { KeyboardEvent } from 'react';
import type { ActionId } from '../../../lib/types';
import { Button, Card, SectionLabel, Spinner, cn } from './ui';

interface AskPanelProps {
  disabled: boolean;
  loading: ActionId | 'custom' | null;
  hasCv: boolean;
  hasJob: boolean;
  question: string;
  onQuestionChange: (value: string) => void;
  onAsk: (action: ActionId | 'custom', question?: string) => void;
}

interface QuickMessage {
  id: ActionId;
  label: string;
  prompt: string;
  needsCv?: boolean;
}

const QUICK_MESSAGES: QuickMessage[] = [
  {
    id: 'visa',
    label: 'Visa sponsorship',
    prompt: 'Does this role offer visa sponsorship or relocation?',
  },
  {
    id: 'summary',
    label: 'Summarise role',
    prompt: 'Summarise key responsibilities, salary & requirements',
  },
  {
    id: 'draft',
    label: 'Draft answer',
    prompt: 'Draft an application answer using my CV',
    needsCv: true,
  },
  {
    id: 'match',
    label: 'Match CV',
    prompt: 'Match my CV qualifications and list gaps',
    needsCv: true,
  },
];

export default function AskPanel({
  disabled,
  loading,
  hasCv,
  hasJob,
  question,
  onQuestionChange,
  onAsk,
}: AskPanelProps) {
  const busy = loading !== null;

  function submitCustom() {
    if (!question.trim() || disabled || busy) return;
    onAsk('custom', question.trim());
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      submitCustom();
    }
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <div>
          <SectionLabel>Ask Wingman</SectionLabel>
          <p className="mt-1 text-sm text-muted">Quick suggestions</p>
        </div>
        {busy && <Spinner label="Working…" />}
      </div>

      <div className="mt-2.5 flex flex-col gap-1.5">
        {QUICK_MESSAGES.map((msg) => {
          const blockedByCv = msg.needsCv && !hasCv;
          const isDisabled = disabled || busy || blockedByCv || !hasJob;
          const isCurrentLoading = loading === msg.id;

          return (
            <button
              key={msg.id}
              type="button"
              onClick={() => onAsk(msg.id)}
              disabled={isDisabled}
              title={
                blockedByCv
                  ? 'Upload your CV first'
                  : !hasJob
                    ? 'Capture a job posting first'
                    : undefined
              }
              className={cn(
                'flex w-full items-center justify-between border px-3 py-2 text-left text-xs transition-colors',
                isDisabled
                  ? 'cursor-not-allowed border-line/50 bg-paper/20 text-muted/50'
                  : 'border-line bg-card text-ink hover:border-accent hover:bg-paper',
              )}
            >
              <div className="min-w-0 pr-2">
                <span className="font-medium text-ink">{msg.label}: </span>
                <span className="text-muted">{msg.prompt}</span>
              </div>
              <div className="shrink-0 text-[10px] font-medium">
                {isCurrentLoading ? (
                  <span className="text-accent">Working…</span>
                ) : blockedByCv ? (
                  <span className="text-muted">Needs CV</span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3.5">
        <label htmlFor="custom-question" className="text-xs font-medium text-ink">
          Or ask custom question
        </label>
        <textarea
          id="custom-question"
          value={question}
          onChange={(event) => onQuestionChange(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={3}
          maxLength={2000}
          placeholder="e.g. Does this role require travel? Draft an answer to “Why do you want this job?”"
          className="mt-1.5 w-full resize-y border border-line bg-paper/50 px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/20"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[10px] text-muted">
            {question.trim() ? `${question.length.toLocaleString()}/2,000` : '⌘/Ctrl + Enter to ask'}
          </span>
          <Button
            size="sm"
            variant="primary"
            onClick={submitCustom}
            disabled={disabled || busy || !question.trim() || !hasJob}
          >
            Ask
          </Button>
        </div>
      </div>

      {!hasCv && (
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Drafting and CV matching need a CV. Visa and summary answers work from the posting alone.
        </p>
      )}
    </Card>
  );
}
