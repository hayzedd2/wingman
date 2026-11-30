import {
  ProviderError,
  backoffSeconds,
  errorForStatus,
  parseRetryAfter,
  rateLimitMessage,
  type ProviderDebugInfo,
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
const DEFAULT_MAX_TOKENS = 2_500;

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

export function extractPayloadError(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;

  // Cloudflare errors array: { success: false, errors: [{ message: "...", code: ... }] }
  if (Array.isArray(obj.errors) && obj.errors.length > 0) {
    const messages = obj.errors
      .map((err) => {
        if (typeof err === 'string') return err;
        if (err && typeof err === 'object') {
          const e = err as Record<string, unknown>;
          return typeof e.message === 'string' ? e.message : JSON.stringify(e);
        }
        return '';
      })
      .filter(Boolean);
    if (messages.length > 0) return messages.join('; ');
  }

  // Standard OpenAI error object: { error: { message: "...", type: "..." } } or { error: "..." }
  if (obj.error) {
    if (typeof obj.error === 'string') return obj.error;
    if (typeof obj.error === 'object') {
      const e = obj.error as Record<string, unknown>;
      if (typeof e.message === 'string') return e.message;
      return JSON.stringify(e);
    }
  }

  // Message field: { message: "..." } if success is explicitly false
  if (obj.success === false && typeof obj.message === 'string') {
    return obj.message;
  }

  // Safety filter or length finish reason
  const choices = Array.isArray(obj.choices)
    ? obj.choices
    : (obj.result as Record<string, unknown> | undefined)?.choices;
  if (Array.isArray(choices) && choices.length > 0) {
    const first = choices[0] as {
      finish_reason?: unknown;
      message?: {
        content?: unknown;
        reasoning?: unknown;
        reasoning_content?: unknown;
      };
    };
    const finishReason = first?.finish_reason;
    if (finishReason === 'content_filter') {
      return 'The provider’s content safety filter blocked the response.';
    }
    const hasContent =
      typeof first?.message?.content === 'string' && first.message.content.trim().length > 0;
    const hasReasoning = Boolean(
      first?.message?.reasoning || first?.message?.reasoning_content,
    );
    if (finishReason === 'length' && !hasContent) {
      if (hasReasoning) {
        return 'The model ran out of tokens while generating internal thoughts (reasoning). Max tokens has been increased to allow full answers.';
      }
      return 'The provider reached the maximum token limit before generating the answer.';
    }
  }

  return null;
}

export function readContent(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;

  // 1. Direct choices (OpenAI format)
  let choices = obj.choices;

  // 2. Wrapped result choices (Cloudflare / proxy wrapped OpenAI)
  if (!Array.isArray(choices) && obj.result && typeof obj.result === 'object') {
    choices = (obj.result as Record<string, unknown>).choices;
  }

  if (Array.isArray(choices) && choices.length > 0) {
    const first = choices[0] as {
      message?: {
        content?: unknown;
        refusal?: unknown;
        reasoning?: unknown;
        reasoning_content?: unknown;
      };
      text?: unknown;
      delta?: { content?: unknown };
      finish_reason?: unknown;
    };

    const content = first?.message?.content ?? first?.delta?.content ?? first?.message?.refusal;

    if (typeof content === 'string') {
      const trimmed = content.trim();
      if (trimmed) return trimmed;
    }

    if (Array.isArray(content)) {
      const joined = content
        .map((part) => {
          if (typeof part === 'string') return part;
          if (part && typeof part === 'object') {
            const p = part as Record<string, unknown>;
            if (typeof p.text === 'string') return p.text;
            if (typeof p.content === 'string') return p.content;
          }
          return '';
        })
        .join('')
        .trim();
      if (joined) return joined;
    }

    if (typeof first?.text === 'string' && first.text.trim()) {
      return first.text.trim();
    }

    // If content is null but reasoning completed with 'stop'
    const reasoning = first?.message?.reasoning ?? first?.message?.reasoning_content;
    if (typeof reasoning === 'string' && reasoning.trim() && first?.finish_reason === 'stop') {
      return reasoning.trim();
    }
  }

  // 3. Cloudflare native format: { result: { response: "..." } } or { response: "..." }
  if (obj.result && typeof obj.result === 'object') {
    const res = (obj.result as Record<string, unknown>).response;
    if (typeof res === 'string' && res.trim()) return res.trim();
  }
  if (typeof obj.response === 'string' && obj.response.trim()) {
    return obj.response.trim();
  }

  // 4. Direct result string: { result: "..." }
  if (typeof obj.result === 'string' && obj.result.trim()) {
    return obj.result.trim();
  }

  // 5. Gemini native format: { candidates: [{ content: { parts: [{ text: "..." }] } }] }
  if (Array.isArray(obj.candidates) && obj.candidates.length > 0) {
    const cand = obj.candidates[0] as Record<string, unknown>;
    const cContent = cand?.content as Record<string, unknown> | undefined;
    if (Array.isArray(cContent?.parts) && cContent.parts.length > 0) {
      const text = cContent.parts
        .map((part) => (typeof (part as { text?: unknown })?.text === 'string' ? (part as { text: string }).text : ''))
        .join('')
        .trim();
      if (text) return text;
    }
  }

  // 6. Output text / text field: { output_text: "..." } or { output: "..." }
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  if (typeof obj.output === 'string' && obj.output.trim()) {
    return obj.output.trim();
  }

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
            {
              cause: error,
              debugInfo: {
                url,
                model,
                requestBody: body,
              },
            },
          );
        }

        const rawBody = await response.text().catch(() => '');
        const debugInfo: ProviderDebugInfo = {
          url,
          model,
          status: response.status,
          responseBody: rawBody,
          requestBody: body,
        };

        if (!response.ok) {
          const retryAfter = parseRetryAfter(response.headers.get('retry-after'));
          const providerError = errorForStatus(response.status, rawBody, retryAfter, debugInfo);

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
              debugInfo,
            });
          }
          throw providerError;
        }

        let payload: unknown;
        try {
          payload = JSON.parse(rawBody);
        } catch (error) {
          throw new ProviderError('bad_response', 'The provider returned a response that was not JSON.', {
            status: response.status,
            cause: error,
            detail: rawBody.slice(0, 300),
            debugInfo,
          });
        }

        const payloadError = extractPayloadError(payload);
        if (payloadError) {
          throw new ProviderError('bad_request', `Provider returned an error: ${payloadError}`, {
            status: response.status,
            detail: payloadError,
            debugInfo,
          });
        }

        const content = readContent(payload);
        if (!content) {
          throw new ProviderError(
            'bad_response',
            'The provider returned no answer text. Check that the model name is correct.',
            {
              status: response.status,
              detail: rawBody.slice(0, 300),
              debugInfo,
            },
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
