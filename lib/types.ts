import type { ProviderDebugInfo } from './errors';

export type PresetId = 'cloudflare' | 'gemini' | 'groq' | 'openrouter' | 'custom';

export type MessageRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: MessageRole;
  content: string;
}

export interface AppError {
  message: string;
  detail?: string;
  debugInfo?: ProviderDebugInfo;
}

export interface Settings {
  presetId: PresetId;
  baseUrl: string;
  model: string;
  apiKey: string;
  /** Set once the user has accepted the selected provider's privacy warning. */
  acknowledgedWarnings: Partial<Record<PresetId, boolean>>;
}

export interface CvRecord {
  fileName: string;
  text: string;
  charCount: number;
  updatedAt: number;
  source: 'pdf' | 'text';
}

export interface JobSnapshot {
  url: string;
  pageTitle: string;
  title: string;
  company: string;
  description: string;
  selection: string;
  capturedAt: number;
}

export type ActionId = 'visa' | 'summary' | 'draft' | 'match';

export interface Answer {
  id: string;
  action: ActionId | 'custom';
  label: string;
  text: string;
  createdAt: number;
  model: string;
  presetId: PresetId;
}

export interface ProviderConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export type ProfileLinkId = 'linkedin' | 'github' | 'portfolio';

export type ProfileLinks = Record<ProfileLinkId, string>;
