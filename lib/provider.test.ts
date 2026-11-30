import { describe, expect, it, vi } from 'vitest';
import { ProviderError } from './errors';
import { OpenAICompatibleProvider, chatCompletionsUrl } from './provider';

function jsonResponse(payload: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers as Record<string, string>) },
  });
}

const messages = [{ role: 'user' as const, content: 'Hello' }];

function makeProvider(overrides: { apiKey?: string; model?: string } = {}) {
  return new OpenAICompatibleProvider({
    baseUrl: 'https://api.example.com/v1',
    model: overrides.model ?? 'test-model',
    apiKey: overrides.apiKey ?? 'secret',
  });
}

describe('chatCompletionsUrl', () => {
  it('appends the path once', () => {
    expect(chatCompletionsUrl('https://api.example.com/v1')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
    expect(chatCompletionsUrl('https://api.example.com/v1/')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
    expect(chatCompletionsUrl('https://api.example.com/v1/chat/completions')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
  });

  it('normalizes accidental double slashes in base URL paths', () => {
    expect(
      chatCompletionsUrl(
        'https://api.cloudflare.com/client/v4/accounts/afb3a667f6b1227db8e1b3affcae172c//ai/v1',
      ),
    ).toBe(
      'https://api.cloudflare.com/client/v4/accounts/afb3a667f6b1227db8e1b3affcae172c/ai/v1/chat/completions',
    );
  });
});

describe('OpenAICompatibleProvider', () => {
  it('sends an OpenAI-style request and reads the answer', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: '  Grounded answer.  ' } }] }),
    );
    const result = await makeProvider().generate(messages, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result).toBe('Grounded answer.');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.com/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer secret');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('test-model');
    expect(body.stream).toBe(false);
    expect(body.messages).toEqual(messages);
  });

  it('reads array content parts', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: [{ text: 'one ' }, { text: 'two' }] } }] }),
    );
    const result = await makeProvider().generate(messages, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toBe('one two');
  });

  it('omits the auth header for keyless local endpoints', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] }),
    );
    await makeProvider({ apiKey: '' }).generate(messages, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it('turns a bad key into a friendly auth error', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: { message: 'Invalid API key' } }, { status: 401 }),
    );
    await expect(
      makeProvider().generate(messages, { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toMatchObject({ kind: 'auth' });
  });

  it('does not silently retry a long rate limit', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        { error: { message: 'slow down' } },
        { status: 429, headers: { 'retry-after': '120' } },
      ),
    );
    const error = await makeProvider()
      .generate(messages, { fetchImpl: fetchImpl as unknown as typeof fetch })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).kind).toBe('rate_limit');
    expect((error as ProviderError).message).toContain('about 2 minutes');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reports malformed success bodies instead of returning an empty answer', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ choices: [] }));
    await expect(
      makeProvider().generate(messages, { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toMatchObject({ kind: 'bad_response' });
  });

  it('reads Cloudflare wrapped choices in result.choices', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        result: { choices: [{ message: { content: 'Cloudflare wrapped answer.' } }] },
        success: true,
      }),
    );
    const result = await makeProvider().generate(messages, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toBe('Cloudflare wrapped answer.');
  });

  it('reads Cloudflare native response format in result.response', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        result: { response: 'Cloudflare native response.' },
        success: true,
      }),
    );
    const result = await makeProvider().generate(messages, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toBe('Cloudflare native response.');
  });

  it('extracts Cloudflare error array with status 200 and captures debug info', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        errors: [{ code: 1000, message: "Model '@cf/openai/gpt-oss-120b' not found" }],
        success: false,
        result: null,
      }),
    );
    const caught = await makeProvider()
      .generate(messages, { fetchImpl: fetchImpl as unknown as typeof fetch })
      .catch((e: unknown) => e);

    expect(caught).toBeInstanceOf(ProviderError);
    const error = caught as ProviderError;
    expect(error.message).toContain("Model '@cf/openai/gpt-oss-120b' not found");
    expect(error.debugInfo?.url).toBe('https://api.example.com/v1/chat/completions');
    expect(error.debugInfo?.responseBody).toContain('Model');
  });

  it('detects reasoning model running out of tokens with finish_reason length and null content', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        choices: [
          {
            finish_reason: 'length',
            message: {
              role: 'assistant',
              content: null,
              reasoning: 'We need to answer...',
            },
          },
        ],
      }),
    );
    const caught = await makeProvider()
      .generate(messages, { fetchImpl: fetchImpl as unknown as typeof fetch })
      .catch((e: unknown) => e);

    expect(caught).toBeInstanceOf(ProviderError);
    const error = caught as ProviderError;
    expect(error.message).toContain('ran out of tokens while generating internal thoughts');
  });

  it('rejects an incomplete configuration before making a request', async () => {
    const fetchImpl = vi.fn();
    await expect(
      makeProvider({ model: '' }).generate(messages, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ kind: 'config' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
