import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatCompletion, isAIConfigured, parseModelJson } from '@/lib/server/ai';

describe('parseModelJson', () => {
  it('parses plain JSON', () => {
    expect(parseModelJson('{"a":1}')).toEqual({ a: 1 });
  });
  it('strips markdown fences', () => {
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it('extracts the object from surrounding prose', () => {
    expect(parseModelJson('Acá está:\n{"grade":"correcto"}\nSaludos')).toEqual({ grade: 'correcto' });
  });
  it('extracts arrays', () => {
    expect(parseModelJson('Result: [{"term":"x"}]')).toEqual([{ term: 'x' }]);
  });
  it('returns null for garbage', () => {
    expect(parseModelJson('no json here')).toBeNull();
  });
});

describe('chatCompletion', () => {
  beforeEach(() => {
    vi.stubEnv('AI_BASE_URL', 'https://ai.example/v1/');
    vi.stubEnv('AI_API_KEY', 'secret');
    vi.stubEnv('AI_MODEL', 'test-model');
    vi.stubEnv('AI_JSON_MODE', '');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const ok = (content: string) =>
    new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

  it('is unconfigured without all three variables', () => {
    vi.stubEnv('AI_MODEL', '');
    expect(isAIConfigured()).toBe(false);
  });

  it('posts an OpenAI-style request to {base}/chat/completions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(' hola '));
    vi.stubGlobal('fetch', fetchMock);
    const reply = await chatCompletion([{ role: 'user', content: 'hi' }], { maxTokens: 10, temperature: 0, json: true });
    expect(reply).toBe('hola');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://ai.example/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer secret');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: 'test-model', max_tokens: 10, response_format: { type: 'json_object' } });
  });

  it('retries without response_format when the provider rejects it', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('response_format not supported', { status: 400 }))
      .mockResolvedValueOnce(ok('{}'));
    vi.stubGlobal('fetch', fetchMock);
    await chatCompletion([{ role: 'user', content: 'hi' }], { maxTokens: 10, temperature: 0, json: true });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).response_format).toBeUndefined();
  });

  it('does not retry other client errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('bad key', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(chatCompletion([{ role: 'user', content: 'hi' }], { maxTokens: 10, temperature: 0 })).rejects.toThrow('401');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries an empty reply instead of failing at once', async () => {
    const empty = new Response(JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] }), { status: 200 });
    const fetchMock = vi.fn().mockResolvedValueOnce(empty).mockResolvedValueOnce(ok('hola'));
    vi.stubGlobal('fetch', fetchMock);
    const reply = await chatCompletion([{ role: 'user', content: 'hi' }], { maxTokens: 10, temperature: 0 });
    expect(reply).toBe('hola');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives a thinking model more room when its reasoning used the whole budget', async () => {
    const thinking = new Response(
      JSON.stringify({ choices: [{ message: { content: '', reasoning_content: 'pensando...' }, finish_reason: 'length' }] }),
      { status: 200 },
    );
    const fetchMock = vi.fn().mockResolvedValueOnce(thinking).mockResolvedValueOnce(ok('hola'));
    vi.stubGlobal('fetch', fetchMock);
    await chatCompletion([{ role: 'user', content: 'hi' }], { maxTokens: 100, temperature: 0 });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).max_tokens).toBe(200);
  });

  it('names the finish reason when every reply comes back empty', async () => {
    const empty = () => new Response(JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'content_filter' }] }), { status: 200 });
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => empty()));
    await expect(chatCompletion([{ role: 'user', content: 'hi' }], { maxTokens: 10, temperature: 0 })).rejects.toThrow(/empty response.*content_filter/);
  });

  it('retries server errors', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('oops', { status: 502 })).mockResolvedValueOnce(ok('ok'));
    vi.stubGlobal('fetch', fetchMock);
    expect(await chatCompletion([{ role: 'user', content: 'hi' }], { maxTokens: 10, temperature: 0 })).toBe('ok');
  });

  it('never starts a retry past its deadline', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response('oops', { status: 502 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      chatCompletion([{ role: 'user', content: 'hi' }], { maxTokens: 10, temperature: 0, deadline: Date.now() + 1000 }),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('cuts each attempt short so it ends by the deadline', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            signal = init.signal ?? undefined;
            signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
          }),
      ),
    );
    const started = Date.now();
    await expect(
      chatCompletion([{ role: 'user', content: 'hi' }], {
        maxTokens: 10,
        temperature: 0,
        timeoutMs: 60_000,
        deadline: Date.now() + 300,
      }),
    ).rejects.toThrow(/timed out/);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
