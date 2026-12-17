import { useState } from 'react';
import type { PresetId, ProfileLinks, Settings } from '../../../lib/types';
import { PRESETS, getPreset } from '../../../lib/presets';
import { PROFILE_LINK_FIELDS, validateProfileLinks } from '../../../lib/links';
import { errorMessage, ProviderError, type ProviderDebugInfo } from '../../../lib/errors';
import { friendlyOrigin, requestApiPermission } from '../../../lib/permissions';
import { createProvider } from '../../../lib/provider';
import { Button, Card, InlineError, SectionLabel, Spinner, cn } from './ui';

interface SettingsViewProps {
  settings: Settings;
  links: ProfileLinks;
  onSave: (next: Settings) => Promise<void>;
  onSaveLinks: (next: ProfileLinks) => Promise<void>;
  onBack: () => void;
}

const inputClass =
  'mt-1.5 w-full border border-line bg-paper/50 px-3 py-2 text-xs text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/20';

function validate(settings: Settings): string | null {
  const baseUrl = settings.baseUrl.trim();
  if (!baseUrl) return 'Add a base URL.';
  if (!/^https?:\/\//i.test(baseUrl)) {
    return 'The base URL must start with http:// or https://.';
  }
  try {
    new URL(baseUrl);
  } catch {
    return 'That base URL is not a valid URL.';
  }
  if (baseUrl.includes('<ACCOUNT_ID>')) {
    return 'Replace <ACCOUNT_ID> with your Cloudflare account ID.';
  }
  if (!settings.model.trim()) return 'Add a model name.';
  if (settings.presetId !== 'custom' && !settings.apiKey.trim()) {
    return 'Add your API key.';
  }
  const preset = getPreset(settings.presetId);
  if (preset.warning && !settings.acknowledgedWarnings[settings.presetId]) {
    return 'Read and acknowledge the privacy warning before saving.';
  }
  return null;
}

export default function SettingsView({ settings, links, onSave, onSaveLinks, onBack }: SettingsViewProps) {
  const [draft, setDraft] = useState<Settings>({
    ...settings,
    acknowledgedWarnings: { ...settings.acknowledgedWarnings },
  });
  const [linkDraft, setLinkDraft] = useState<ProfileLinks>({ ...links });
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testDebug, setTestDebug] = useState<ProviderDebugInfo | null>(null);
  const [showTestDebug, setShowTestDebug] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkStatus, setLinkStatus] = useState<string | null>(null);
  const [linksSaving, setLinksSaving] = useState(false);

  const preset = getPreset(draft.presetId);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setStatus(null);
  }

  function choosePreset(id: PresetId) {
    const next = getPreset(id);
    setDraft((current) => ({
      ...current,
      presetId: id,
      baseUrl: next.baseUrl,
      model: next.model,
      apiKey: id === current.presetId ? current.apiKey : '',
    }));
    setError(null);
    setStatus(null);
  }

  async function handleSave() {
    const problem = validate(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const granted = await requestApiPermission(draft.baseUrl);
      if (!granted) {
        setError(
          `Chrome did not grant access to ${friendlyOrigin(draft.baseUrl)}. Wingman needs that permission to send requests.`,
        );
        return;
      }
      await onSave({
        ...draft,
        baseUrl: draft.baseUrl.trim(),
        model: draft.model.trim(),
        apiKey: draft.apiKey.trim(),
      });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  function updateLink(id: keyof ProfileLinks, value: string) {
    setLinkDraft((current) => ({ ...current, [id]: value }));
    setLinkError(null);
    setLinkStatus(null);
  }

  async function handleSaveLinks() {
    const { links: cleaned, error: problem } = validateProfileLinks(linkDraft);
    if (problem) {
      setLinkError(problem);
      setLinkStatus(null);
      return;
    }
    setLinkError(null);
    setLinksSaving(true);
    try {
      await onSaveLinks(cleaned);
      setLinkDraft(cleaned);
      setLinkStatus('Links saved. Click a tab in Wingman to copy one.');
    } catch (caught) {
      setLinkError(errorMessage(caught));
    } finally {
      setLinksSaving(false);
    }
  }

  async function handleTest() {
    const problem = validate(draft);
    if (problem) {
      setError(problem);
      setTestDebug(null);
      return;
    }
    setError(null);
    setStatus(null);
    setTestDebug(null);
    setTesting(true);
    try {
      const granted = await requestApiPermission(draft.baseUrl);
      if (!granted) {
        setError(`Chrome did not grant access to ${friendlyOrigin(draft.baseUrl)}.`);
        return;
      }
      const provider = createProvider(draft);
      const reply = await provider.generate(
        [{ role: 'user', content: 'Reply with the single word OK.' }],
        { maxTokens: 8, timeoutMs: 30_000, maxAttempts: 1 },
      );
      setStatus(`Connection works. The model replied: “${reply.slice(0, 80)}”`);
    } catch (caught) {
      if (caught instanceof ProviderError) {
        setError(caught.message);
        setTestDebug(caught.debugInfo ?? null);
      } else {
        setError(errorMessage(caught));
        setTestDebug(null);
      }
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button size="sm" variant="ghost" onClick={onBack}>
          ← Back
        </Button>
        <SectionLabel>Settings</SectionLabel>
      </div>

      <Card>
        <SectionLabel>Provider</SectionLabel>
        <p className="mt-1 text-sm text-muted">
          Any OpenAI-compatible endpoint works. Presets are shortcuts, not lock-in.
        </p>

        <label htmlFor="preset" className="mt-3 block text-xs font-medium text-ink">
          Preset
        </label>
        <select
          id="preset"
          value={draft.presetId}
          onChange={(event) => choosePreset(event.target.value as PresetId)}
          className={inputClass}
        >
          {PRESETS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>

        <div
          className={cn(
            'mt-3 border p-3 text-xs leading-relaxed',
            preset.warning
              ? 'border-warm/30 bg-warm/5 text-warm'
              : 'border-accent/20 bg-accent/5 text-ink/80',
          )}
        >
          <span>{preset.warning ? preset.warning : preset.summary}</span>
        </div>

        {preset.warning && (
          <label className="mt-3 flex cursor-pointer items-start gap-2 border border-line bg-paper/50 p-3 text-xs leading-relaxed text-ink">
            <input
              type="checkbox"
              checked={Boolean(draft.acknowledgedWarnings[draft.presetId])}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  acknowledgedWarnings: {
                    ...current.acknowledgedWarnings,
                    [draft.presetId]: event.target.checked,
                  },
                }))
              }
              className="mt-0.5 h-3.5 w-3.5 accent-[#0f766e]"
            />
            <span>I understand the privacy trade-off and still want to send my CV to this provider.</span>
          </label>
        )}

        <label htmlFor="base-url" className="mt-4 block text-xs font-medium text-ink">
          Base URL
        </label>
        <input
          id="base-url"
          type="url"
          value={draft.baseUrl}
          onChange={(event) => update('baseUrl', event.target.value)}
          placeholder="https://api.example.com/v1"
          spellCheck={false}
          autoComplete="off"
          className={inputClass}
        />
        {preset.requiresAccountId && (
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Replace <code className="border border-line bg-paper px-1">&lt;ACCOUNT_ID&gt;</code> with your
            Cloudflare account ID. It appears in the dashboard URL:{' '}
            <code className="border border-line bg-paper px-1">dash.cloudflare.com/&lt;ACCOUNT_ID&gt;</code>.
          </p>
        )}

        <label htmlFor="model" className="mt-3 block text-xs font-medium text-ink">
          Model
        </label>
        <input
          id="model"
          type="text"
          value={draft.model}
          onChange={(event) => update('model', event.target.value)}
          placeholder={preset.id === 'openrouter' ? 'e.g. a-current-model:free' : 'model-name'}
          spellCheck={false}
          autoComplete="off"
          className={inputClass}
        />

        <label htmlFor="api-key" className="mt-3 block text-xs font-medium text-ink">
          {preset.keyLabel}
        </label>
        <div className="relative">
          <input
            id="api-key"
            type={showKey ? 'text' : 'password'}
            value={draft.apiKey}
            onChange={(event) => update('apiKey', event.target.value)}
            placeholder={draft.presetId === 'custom' ? 'Optional for local endpoints' : 'Paste your key'}
            spellCheck={false}
            autoComplete="off"
            className={cn(inputClass, 'pr-16')}
          />
          <button
            type="button"
            onClick={() => setShowKey((value) => !value)}
            className="absolute bottom-0 right-0 flex h-[34px] items-center px-3 text-[11px] font-medium text-muted hover:text-ink"
          >
            {showKey ? 'Hide' : 'Show'}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px]">
          {preset.keyUrl && (
            <a
              href={preset.keyUrl}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-accent hover:underline"
            >
              Get a key ↗
            </a>
          )}
          {preset.docsUrl && (
            <a
              href={preset.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-accent hover:underline"
            >
              Provider docs ↗
            </a>
          )}
        </div>
      </Card>

      <Card>
        <SectionLabel>Connection</SectionLabel>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Saving asks Chrome for permission to contact this one origin. Wingman does not request
          access to every site.
        </p>
        {error && <InlineError>{error}</InlineError>}
        {testDebug && (
          <div className="mt-2.5">
            <button
              type="button"
              onClick={() => setShowTestDebug((prev) => !prev)}
              className="text-xs font-medium text-accent hover:underline"
            >
              {showTestDebug ? 'Hide debug details ▲' : 'Show debug details ▼'}
            </button>
            {showTestDebug && (
              <div className="mt-2 border border-line bg-paper/60 p-2.5 text-xs">
                {testDebug.url && (
                  <p className="break-all text-[11px] text-muted">
                    <span className="font-medium text-ink">Endpoint:</span> {testDebug.url}
                  </p>
                )}
                {testDebug.model && (
                  <p className="mt-1 text-[11px] text-muted">
                    <span className="font-medium text-ink">Model:</span> {testDebug.model}
                  </p>
                )}
                {testDebug.status !== undefined && (
                  <p className="mt-1 text-[11px] text-muted">
                    <span className="font-medium text-ink">HTTP Status:</span> {testDebug.status}
                  </p>
                )}
                {testDebug.responseBody && (
                  <div className="mt-2">
                    <p className="text-[10px] font-semibold uppercase text-muted">Raw Provider Response:</p>
                    <pre className="mt-1 max-h-40 overflow-y-auto border border-line bg-card p-2 text-[10px] font-mono leading-snug text-ink whitespace-pre-wrap break-all">
                      {testDebug.responseBody}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {status && (
          <p className="mt-3 border border-accent/25 bg-accent/5 px-3 py-2 text-xs leading-relaxed text-accent-dark">
            {status}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={handleSave} disabled={saving || testing}>
            {saving ? 'Saving…' : 'Save settings'}
          </Button>
          <Button size="sm" onClick={handleTest} disabled={saving || testing}>
            {testing ? 'Testing…' : 'Test connection'}
          </Button>
          <Button size="sm" variant="ghost" onClick={onBack} disabled={saving || testing}>
            Cancel
          </Button>
        </div>
      </Card>

      <Card>
        <SectionLabel>Quick links</SectionLabel>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Save your profile links once. Tabs appear in Wingman so you can copy a link without
          opening the site. Leave a field blank to hide that tab.
        </p>

        {PROFILE_LINK_FIELDS.map((field) => (
          <div key={field.id}>
            <label htmlFor={`profile-link-${field.id}`} className="mt-3 block text-xs font-medium text-ink">
              {field.label}
            </label>
            <input
              id={`profile-link-${field.id}`}
              type="url"
              value={linkDraft[field.id]}
              onChange={(event) => updateLink(field.id, event.target.value)}
              placeholder={field.placeholder}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="none"
              className={inputClass}
            />
          </div>
        ))}

        {linkError && <InlineError>{linkError}</InlineError>}
        {linkStatus && (
          <p className="mt-3 border border-accent/25 bg-accent/5 px-3 py-2 text-xs leading-relaxed text-accent-dark">
            {linkStatus}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={handleSaveLinks} disabled={linksSaving}>
            {linksSaving ? 'Saving…' : 'Save links'}
          </Button>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Links stay on this device in <code className="border border-line bg-paper px-1">chrome.storage.local</code>.
        </p>
      </Card>

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        Your key is stored locally in <code className="border border-line bg-paper px-1">chrome.storage.local</code>.
        Anyone with access to this browser profile or extension build can read it. Use this for
        personal, self-hosted use only.
      </p>
    </div>
  );
}
