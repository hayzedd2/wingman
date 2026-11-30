import {
  ProviderError,
  backoffSeconds,
  errorForStatus,
  parseRetryAfter,
  rateLimitMessage,
} from './errors';
import type { ChatMessage, ProviderConfig } from './types';

export interface GenerateOptions {
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  maxAttempts?: number;
  /** Injectable for tests. */
  fetchImpl?: typeof fetch;
}

export interface Provider {
  generate(messages: ChatMessage[], options?: GenerateOptions): Promise<string>;
}

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_ATTEMPTS = 3;
const MAX_INLINE_WAIT_SECONDS = 30;
const DEFAULT_MAX_TOKENS = 700;

export function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  try {
    const url = new URL(trimmed);
    url.pathname = url.pathname.replace(/\/{2,}/g, '/');
    const path = url.pathname.replace(/\/+$/, '');
    if (/\/chat\/completions$/i.test(path)) {
      url.pathname = path;
      return url.toString();
    }
    url.pathname = `${path}/chat/completions`;
    return url.toString();
  } catch {
    const cleaned = trimmed.replace(/([^:]\/)\/+/g, '$1');
    if (/\/chat\/completions$/i.test(cleaned)) return cleaned;
    return `${cleaned}/chat/completions`;
  }
}

function readContent(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as {
    message?: { content?: unknown };
    text?: unknown;
  };
  const content = first?.message?.content;

  if (typeof content === 'string') {
    const trimmed = content.trim();
    return trimmed || null;
  }
  if (Array.isArray(content)) {
    const joined = content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text;
        }
        return '';
      })
      .join('')
      .trim();
    return joined || null;
  }
  if (typeof first?.text === 'string' && first.text.trim()) return first.text.trim();
  return null;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export class OpenAICompatibleProvider implements Provider {
  private readonly config: ProviderConfig;

  constructor(config: ProviderConfig) {
    this.config = config;
  }

  async generate(messages: ChatMessage[], options: GenerateOptions = {}): Promise<string> {
    const baseUrl = this.config.baseUrl.trim();
    const model = this.config.model.trim();
    const apiKey = this.config.apiKey.trim();

    if (!baseUrl) {
      throw new ProviderError('config', 'Add a base URL in Settings.');
    }
    if (!/^https?:\/\//i.test(baseUrl)) {
      throw new ProviderError(
        'config',
        'The base URL must start with http:// or https://. If you chose Cloudflare, replace <ACCOUNT_ID> with your account ID.',
      );
    }
    if (!model) {
      throw new ProviderError('config', 'Add a model name in Settings.');
    }

    const url = chatCompletionsUrl(baseUrl);
    const fetchImpl = options.fetchImpl ?? fetch;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS);

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) {
        clearTimeout(timer);
        throw new ProviderError('aborted', 'Request cancelled.');
      }
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const body = JSON.stringify({
      model,
      messages,
      temperature: options.temperature ?? 0.2,
      max_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
      stream: false,
    });

    try {
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        let response: Response;
        try {
          response = await fetchImpl(url, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
            },
            body,
            signal: controller.signal,
          });
        } catch (error) {
          if (controller.signal.aborted) {
            if (timedOut) {
              throw new ProviderError(
                'timeout',
                'The provider took too long to respond. Try again.',
                { cause: error },
              );
            }
            throw new ProviderError('aborted', 'Request cancelled.', { cause: error });
          }
          if (attempt < maxAttempts - 1) {
            await sleep(backoffSeconds(attempt) * 1000, controller.signal);
            continue;
          }
          throw new ProviderError(
            'network',
            'Could not reach the provider. Check your internet connection and base URL.',
            { cause: error },
          );
        }

        if (!response.ok) {
          const rawBody = await response.text().catch(() => '');
          const retryAfter = parseRetryAfter(response.headers.get('retry-after'));
          const providerError = errorForStatus(response.status, rawBody, retryAfter);

          const retryable =
            providerError.kind === 'rate_limit' || providerError.kind === 'server';
          if (retryable && attempt < maxAttempts - 1) {
            const wait = backoffSeconds(attempt, retryAfter);
            if (wait <= MAX_INLINE_WAIT_SECONDS) {
              await sleep(wait * 1000, controller.signal);
              continue;
            }
          }
          if (providerError.kind === 'rate_limit' && retryAfter) {
            throw new ProviderError('rate_limit', rateLimitMessage(retryAfter), {
              status: response.status,
              retryAfterSeconds: retryAfter,
              detail: providerError.detail,
            });
          }
          throw providerError;
        }

        let payload: unknown;
        try {
          payload = await response.json();
        } catch (error) {
          throw new ProviderError('bad_response', 'The provider returned a response that was not JSON.', {
            cause: error,
          });
        }

        const content = readContent(payload);
        if (!content) {
          throw new ProviderError(
            'bad_response',
            'The provider returned no answer text. Check that the model name is correct.',
          );
        }
        return content;
      }

      throw new ProviderError('unknown', 'The request failed after several attempts. Try again.');
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function createProvider(config: ProviderConfig): Provider {
  return new OpenAICompatibleProvider(config);
}
