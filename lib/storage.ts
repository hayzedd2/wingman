import { DEFAULT_PRESET_ID, getPreset } from './presets';
import { normalizeProfileLinks } from './links';
import type { CvRecord, JobSnapshot, PresetId, ProfileLinks, Settings } from './types';

const SETTINGS_KEY = 'wingman.settings.v1';
const CV_KEY = 'wingman.cv.v1';
const JOB_KEY = 'wingman.job.v1';
const LAST_ANSWER_KEY = 'wingman.lastAnswer.v1';
const LINKS_KEY = 'wingman.links.v1';

export function defaultSettings(): Settings {
  const preset = getPreset(DEFAULT_PRESET_ID);
  return {
    presetId: preset.id,
    baseUrl: preset.baseUrl,
    model: preset.model,
    apiKey: '',
    acknowledgedWarnings: {},
  };
}

export function normalizeSettings(value: unknown): Settings {
  const fallback = defaultSettings();
  if (!value || typeof value !== 'object') return fallback;
  const raw = value as Partial<Settings>;
  const presetId = isPresetId(raw.presetId) ? raw.presetId : fallback.presetId;
  return {
    presetId,
    baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl : fallback.baseUrl,
    model: typeof raw.model === 'string' ? raw.model : fallback.model,
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '',
    acknowledgedWarnings:
      raw.acknowledgedWarnings && typeof raw.acknowledgedWarnings === 'object'
        ? raw.acknowledgedWarnings
        : {},
  };
}

function isPresetId(value: unknown): value is PresetId {
  return (
    value === 'cloudflare' ||
    value === 'gemini' ||
    value === 'groq' ||
    value === 'openrouter' ||
    value === 'custom'
  );
}

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return normalizeSettings(stored[SETTINGS_KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

export async function loadCv(): Promise<CvRecord | null> {
  const stored = await chrome.storage.local.get(CV_KEY);
  const cv = stored[CV_KEY];
  return isCvRecord(cv) ? cv : null;
}

export async function saveCv(cv: CvRecord): Promise<void> {
  await chrome.storage.local.set({ [CV_KEY]: cv });
}

export async function clearCv(): Promise<void> {
  await chrome.storage.local.remove(CV_KEY);
}

function isCvRecord(value: unknown): value is CvRecord {
  if (!value || typeof value !== 'object') return false;
  const cv = value as Partial<CvRecord>;
  return typeof cv.text === 'string' && typeof cv.fileName === 'string';
}

export async function loadJob(): Promise<JobSnapshot | null> {
  const stored = await chrome.storage.local.get(JOB_KEY);
  const job = stored[JOB_KEY];
  return isJobSnapshot(job) ? job : null;
}

export async function saveJob(job: JobSnapshot): Promise<void> {
  await chrome.storage.local.set({ [JOB_KEY]: job });
}

function isJobSnapshot(value: unknown): value is JobSnapshot {
  if (!value || typeof value !== 'object') return false;
  const job = value as Partial<JobSnapshot>;
  return (
    typeof job.url === 'string' &&
    typeof job.title === 'string' &&
    typeof job.description === 'string'
  );
}

export async function loadLastAnswer(): Promise<import('./types').Answer | null> {
  const stored = await chrome.storage.local.get(LAST_ANSWER_KEY);
  const answer = stored[LAST_ANSWER_KEY];
  if (!answer || typeof answer !== 'object') return null;
  const candidate = answer as import('./types').Answer;
  return typeof candidate.text === 'string' ? candidate : null;
}

export async function saveLastAnswer(answer: import('./types').Answer): Promise<void> {
  await chrome.storage.local.set({ [LAST_ANSWER_KEY]: answer });
}

export async function clearLastAnswer(): Promise<void> {
  await chrome.storage.local.remove(LAST_ANSWER_KEY);
}

export async function loadProfileLinks(): Promise<ProfileLinks> {
  const stored = await chrome.storage.local.get(LINKS_KEY);
  return normalizeProfileLinks(stored[LINKS_KEY]);
}

export async function saveProfileLinks(links: ProfileLinks): Promise<void> {
  await chrome.storage.local.set({ [LINKS_KEY]: links });
}
