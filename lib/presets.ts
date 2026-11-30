import type { PresetId } from './types';

export interface Preset {
  id: PresetId;
  name: string;
  baseUrl: string;
  model: string;
  keyLabel: string;
  keyUrl: string;
  docsUrl: string;
  /** Plain-language summary shown in settings. */
  summary: string;
  /** Shown before the first request when the provider has a privacy trade-off. */
  warning?: string;
  requiresAccountId?: boolean;
}

export const PRESETS: Preset[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    baseUrl: 'https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1',
    model: '@cf/openai/gpt-oss-120b',
    keyLabel: 'Cloudflare API token',
    keyUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    docsUrl: 'https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/',
    summary:
      'Free allowance: 10,000 Neurons/day (roughly 25–45 Wingman requests). Cloudflare says standard inference has zero data retention and your content is not used for training.',
    requiresAccountId: true,
  },
  {
    id: 'gemini',
    name: 'Google Gemini (free tier)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    model: 'gemini-3.8-flash',
    keyLabel: 'Google AI Studio API key',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    docsUrl: 'https://ai.google.dev/gemini-api/docs/openai',
    summary:
      'More generous than Cloudflare, but the free tier has a serious privacy trade-off. Check the live limits for your project in AI Studio.',
    warning:
      "Google's unpaid-services terms say free-tier content may be used to improve its products and may be reviewed by humans. Do not send a CV to Gemini unless you accept that. Cloudflare Workers AI is the privacy-preserving default.",
  },
  {
    id: 'groq',
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-120b',
    keyLabel: 'Groq API key',
    keyUrl: 'https://console.groq.com/keys',
    docsUrl: 'https://console.groq.com/docs/openai',
    summary:
      'Fast, privacy-friendly, and free — but the free plan caps requests at 8K tokens/minute. Long CVs and job posts may hit a 429. Wingman trims text aggressively to help.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (:free model)',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: '',
    keyLabel: 'OpenRouter API key',
    keyUrl: 'https://openrouter.ai/keys',
    docsUrl: 'https://openrouter.ai/docs/api-reference/limits',
    summary:
      'Pick any current model whose ID ends in :free. Free model availability rotates, and the data policy depends on which provider OpenRouter routes to.',
  },
  {
    id: 'custom',
    name: 'Custom OpenAI-compatible',
    baseUrl: '',
    model: '',
    keyLabel: 'API key',
    keyUrl: '',
    docsUrl: '',
    summary:
      'Any endpoint that implements POST /chat/completions with an OpenAI-style request and response. Nothing is hard-coded to a vendor.',
  },
];

export const DEFAULT_PRESET_ID: PresetId = 'cloudflare';

export function getPreset(id: PresetId): Preset {
  return PRESETS.find((preset) => preset.id === id) ?? PRESETS[0]!;
}
