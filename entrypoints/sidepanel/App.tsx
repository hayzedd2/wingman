import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearCv as removeStoredCv,
  clearLastAnswer,
  loadCv,
  loadJob,
  loadLastAnswer,
  loadProfileLinks,
  loadSettings,
  saveCv,
  saveJob,
  saveLastAnswer,
  saveProfileLinks,
  saveSettings,
} from '../../lib/storage';
import { emptyProfileLinks } from '../../lib/links';
import { getPreset } from '../../lib/presets';
import { parseCvFile } from '../../lib/cv';
import { captureActiveJob } from '../../lib/extract';
import { errorMessage, ProviderError } from '../../lib/errors';
import { friendlyOrigin, requestApiPermission } from '../../lib/permissions';
import { createProvider } from '../../lib/provider';
import {
  MAX_OUTPUT_TOKENS,
  actionLabel,
  buildMessages,
} from '../../lib/prompts';
import type {
  ActionId,
  Answer,
  AppError,
  CvRecord,
  JobSnapshot,
  ProfileLinks,
  Settings,
} from '../../lib/types';
import AnswerCard from './components/AnswerCard';
import AskPanel from './components/AskPanel';
import CvCard from './components/CvCard';
import JobCard from './components/JobCard';
import PrivacyNotice from './components/PrivacyNotice';
import ProfileLinksBar from './components/ProfileLinksBar';
import SettingsView from './components/SettingsView';
import { Button, Card, InlineError, SectionLabel } from './components/ui';

interface PendingRequest {
  action: ActionId | 'custom';
  question?: string;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cv, setCv] = useState<CvRecord | null>(null);
  const [job, setJob] = useState<JobSnapshot | null>(null);
  const [links, setLinks] = useState<ProfileLinks>(emptyProfileLinks);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [view, setView] = useState<'main' | 'settings'>('main');

  const [cvBusy, setCvBusy] = useState(false);
  const [cvError, setCvError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [actionLoading, setActionLoading] = useState<ActionId | 'custom' | null>(null);
  const [answerError, setAnswerError] = useState<AppError | string | null>(null);
  const [lastRequest, setLastRequest] = useState<PendingRequest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const autoCaptureStarted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadSettings(), loadCv(), loadJob(), loadLastAnswer(), loadProfileLinks()])
      .then(([storedSettings, storedCv, storedJob, storedAnswer, storedLinks]) => {
        if (cancelled) return;
        setSettings(storedSettings);
        setCv(storedCv);
        setJob(storedJob);
        setAnswer(storedAnswer);
        setLinks(storedLinks);
        setReady(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(errorMessage(error));
        setReady(true);
      });

    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, []);

  const captureJob = useCallback(
    async (silent = false) => {
      setCapturing(true);
      if (!silent) setJobError(null);
      try {
        const snapshot = await captureActiveJob();
        if (snapshot.description.trim().length < 40) {
          throw new Error(
            'No job description was found on this page. Open the posting itself, not a search results page.',
          );
        }
        await saveJob(snapshot);
        setJob(snapshot);
        setJobError(null);
        if (!job || job.url !== snapshot.url) {
          setAnswer(null);
          setLastRequest(null);
          setAnswerError(null);
          await clearLastAnswer();
        }
      } catch (error) {
        if (!silent) setJobError(errorMessage(error));
      } finally {
        setCapturing(false);
      }
    },
    [job],
  );

  useEffect(() => {
    if (!ready || autoCaptureStarted.current) return;
    autoCaptureStarted.current = true;
    if (!job) void captureJob(true);
  }, [ready, job, captureJob]);

  async function handleCvFile(file: File) {
    setCvBusy(true);
    setCvError(null);
    try {
      const record = await parseCvFile(file);
      await saveCv(record);
      setCv(record);
    } catch (error) {
      setCvError(errorMessage(error));
    } finally {
      setCvBusy(false);
    }
  }

  async function handleRemoveCv() {
    setCvBusy(true);
    setCvError(null);
    try {
      await removeStoredCv();
      setCv(null);
    } catch (error) {
      setCvError(errorMessage(error));
    } finally {
      setCvBusy(false);
    }
  }

  async function acknowledgePrivacy() {
    if (!settings) return;
    const next: Settings = {
      ...settings,
      acknowledgedWarnings: {
        ...settings.acknowledgedWarnings,
        [settings.presetId]: true,
      },
    };
    setSettings(next);
    await saveSettings(next);
  }

  async function handleSaveSettings(next: Settings) {
    await saveSettings(next);
    setSettings(next);
    setView('main');
  }

  async function handleSaveLinks(next: ProfileLinks) {
    await saveProfileLinks(next);
    setLinks(next);
  }

  async function clearAnswer() {
    setAnswer(null);
    setLastRequest(null);
    setAnswerError(null);
    await clearLastAnswer();
  }

  async function run(request: PendingRequest) {
    if (!settings || !job) return;

    setAnswerError(null);
    const preset = getPreset(settings.presetId);

    if (!job.description.trim()) {
      setAnswerError('Capture a job description first, then try again.');
      return;
    }
    if (settings.baseUrl.includes('<ACCOUNT_ID>')) {
      setAnswerError('Replace <ACCOUNT_ID> with your Cloudflare account ID in Settings.');
      setView('settings');
      return;
    }
    if (preset.id !== 'custom' && !settings.apiKey.trim()) {
      setAnswerError('Add your API key in Settings before asking Wingman.');
      setView('settings');
      return;
    }
    if (preset.warning && !settings.acknowledgedWarnings[preset.id]) {
      setAnswerError('Review and acknowledge the privacy warning before using this provider.');
      return;
    }
    if ((request.action === 'draft' || request.action === 'match') && !cv) {
      setAnswerError('Upload your CV first. Drafts and matches use only CV facts.');
      return;
    }
    if (request.action === 'custom' && !request.question?.trim()) {
      setAnswerError('Type a question first.');
      return;
    }

    setLastRequest(request);
    setActionLoading(request.action);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const granted = await requestApiPermission(settings.baseUrl);
      if (!granted) {
        throw new ProviderError(
          'permission',
          `Chrome did not grant access to ${friendlyOrigin(settings.baseUrl)}. Allow it when Chrome asks, then try again.`,
        );
      }

      const provider = createProvider(settings);
      const messages = buildMessages({
        action: request.action,
        job,
        cvText: cv?.text,
        question: request.question,
      });
      const text = await provider.generate(messages, {
        signal: controller.signal,
        maxTokens: MAX_OUTPUT_TOKENS,
      });

      const result: Answer = {
        id: crypto.randomUUID(),
        action: request.action,
        label: actionLabel(request.action),
        text,
        createdAt: Date.now(),
        model: settings.model,
        presetId: settings.presetId,
      };
      setAnswer(result);
      await saveLastAnswer(result);
    } catch (error) {
      if (controller.signal.aborted) {
        setAnswerError('Request cancelled.');
      } else if (error instanceof ProviderError) {
        setAnswerError({
          message: errorMessage(error),
          detail: error.detail,
          debugInfo: error.debugInfo,
        });
      } else {
        setAnswerError(errorMessage(error));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setActionLoading(null);
    }
  }

  function useSelectionAsQuestion(text: string) {
    setQuestion(text);
    requestAnimationFrame(() => {
      document
        .getElementById('custom-question')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  const loadingLabel = actionLoading
    ? actionLoading === 'custom'
      ? 'Answering your question'
      : `${actionLabel(actionLoading)} in progress`
    : null;

  if (!ready || !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        {loadError ? (
          <InlineError>{loadError}</InlineError>
        ) : (
          <p className="text-sm text-muted">Loading Wingman…</p>
        )}
      </div>
    );
  }

  const preset = getPreset(settings.presetId);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line/80 bg-paper/90 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-[560px] items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="bg-accent px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
              W
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[17px] font-semibold leading-none tracking-tight text-ink">
                Wingman
              </h1>
              <p className="mt-0.5 truncate text-[10px] text-muted">
                Grounded answers. No invented experience.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setView(view === 'settings' ? 'main' : 'settings')}
          >
            {view === 'settings' ? 'Close' : 'Settings'}
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[560px] flex-1 space-y-4 px-4 py-4">
        {view === 'settings' ? (
          <SettingsView
            settings={settings}
            links={links}
            onSave={handleSaveSettings}
            onSaveLinks={handleSaveLinks}
            onBack={() => setView('main')}
          />
        ) : (
          <>
            <PrivacyNotice
              settings={settings}
              onAcknowledge={acknowledgePrivacy}
              onOpenSettings={() => setView('settings')}
            />

            {!settings.apiKey.trim() && preset.id !== 'custom' && (
              <Card className="border-accent/30 bg-accent/[0.04]">
                <SectionLabel>One step left</SectionLabel>
                <p className="mt-1 text-sm font-medium text-ink">Connect a free provider</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Add an API key for {preset.name}, or pick another preset. Your CV never leaves
                  this device until you ask a question.
                </p>
                <Button size="sm" className="mt-3" onClick={() => setView('settings')}>
                  Open settings
                </Button>
              </Card>
            )}

            <ProfileLinksBar links={links} />

            <CvCard
              cv={cv}
              busy={cvBusy}
              error={cvError}
              onFile={handleCvFile}
              onRemove={handleRemoveCv}
            />

            <JobCard
              job={job}
              capturing={capturing}
              error={jobError}
              onRefresh={() => void captureJob(false)}
              onUseSelection={useSelectionAsQuestion}
            />

            <AskPanel
              disabled={!job || !settings}
              loading={actionLoading}
              hasCv={Boolean(cv)}
              hasJob={Boolean(job)}
              question={question}
              onQuestionChange={setQuestion}
              onAsk={(action, askedQuestion) => void run({ action, question: askedQuestion })}
            />

            <AnswerCard
              answer={answer}
              loadingLabel={loadingLabel}
              error={answerError}
              canRetry={Boolean(lastRequest)}
              onClear={() => void clearAnswer()}
              onRetry={() => lastRequest && void run(lastRequest)}
            />
          </>
        )}
      </main>

      <footer className="px-4 pb-4 pt-1 text-center text-[10px] leading-relaxed text-muted">
        Wingman never fills or submits applications. Free, self-hostable, no telemetry.
      </footer>
    </div>
  );
}
