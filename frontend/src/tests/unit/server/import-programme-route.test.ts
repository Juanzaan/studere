import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.fn();
vi.mock('@clerk/nextjs/server', () => ({ auth: () => authMock() }));

// No real AI call: the model client is mocked, the rest of lib/server/ai.ts is kept.
const chatCompletion = vi.fn();
vi.mock('@/lib/server/ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/ai')>()),
  chatCompletion: (...args: unknown[]) => chatCompletion(...args),
}));

import { POST as importProgramme } from '@/app/api/import-programme/route';
import { __resetMemoryStore } from '@/lib/server/rate-limit';
import { __clearCache } from '@/lib/server/cache';

const PROGRAMME = {
  weeks: [
    { index: 1, label: 'Unidad 1', startDate: '2027-03-08', topics: [{ title: 'Cinemática' }] },
    { index: 2, label: 'Unidad 2', topics: [{ title: 'Dinámica' }] },
  ],
  topicsWithoutWeek: [],
  bibliography: [{ raw: 'Resnick, Física' }],
};

const photo = 'data:image/jpeg;base64,' + 'A'.repeat(400);

function post(body: unknown, ip = '9.9.9.9') {
  return new Request('http://localhost/api/import-programme', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `${ip}, 10.0.0.1` },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  __resetMemoryStore();
  __clearCache();
  chatCompletion.mockReset();
  authMock.mockResolvedValue({ userId: 'user_1' });
  vi.stubEnv('AI_BASE_URL', 'https://ai.example/v1');
  vi.stubEnv('AI_API_KEY', 'secret');
  vi.stubEnv('AI_MODEL', 'test-model');
  vi.stubEnv('AI_VISION_MODEL', 'vision-model');
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('POST /api/import-programme', () => {
  it('requires a signed-in user', async () => {
    authMock.mockResolvedValue({ userId: null });
    const res = await importProgramme(post({ text: 'Semana 1: Cinemática' }));
    expect(res.status).toBe(401);
    expect(chatCompletion).not.toHaveBeenCalled();
  });

  it('refuses five images without calling the model', async () => {
    const res = await importProgramme(post({ images: [photo, photo, photo, photo, photo] }));
    expect(res.status).toBe(400);
    expect(chatCompletion).not.toHaveBeenCalled();
  });

  it('refuses bad input', async () => {
    for (const body of [{}, { text: '   ' }, { text: 'a'.repeat(40_001) }, { images: [] }, { images: ['https://evil.example/a.jpg'] }, { text: 'x', images: [photo] }]) {
      const res = await importProgramme(post(body));
      expect(res.status).toBe(400);
    }
    expect(chatCompletion).not.toHaveBeenCalled();
  });

  it('answers 503 for photos without a vision model', async () => {
    vi.stubEnv('AI_VISION_MODEL', '');
    const res = await importProgramme(post({ images: [photo] }));
    expect(res.status).toBe(503);
  });

  it('charges once on a miss and serves a cache hit without charging, for any user', async () => {
    vi.stubEnv('RATE_LIMIT_PROGRAMME_USER', '1');
    chatCompletion.mockResolvedValue(JSON.stringify(PROGRAMME));

    const first = await importProgramme(post({ text: 'Programa de Física I' }));
    expect(first.status).toBe(200);
    const body = await first.json();
    expect(body.cached).toBe(false);
    expect(body.weeks).toHaveLength(2);
    expect(body.weeks[0]).toMatchObject({ index: 1, startDate: '2027-03-08', topics: [{ title: 'Cinemática' }] });
    expect(body.bibliography).toEqual([{ raw: 'Resnick, Física' }]);
    expect(chatCompletion).toHaveBeenCalledTimes(1);

    // Same content: served from the cache, not charged (the user is at the limit of 1).
    const repeat = await importProgramme(post({ text: 'Programa de Física I' }));
    expect(repeat.status).toBe(200);
    expect((await repeat.json()).cached).toBe(true);

    // Programmes are not personal: another student uploading it gets the cached copy.
    authMock.mockResolvedValue({ userId: 'user_2' });
    const other = await importProgramme(post({ text: 'Programa de Física I' }, '8.8.8.8'));
    expect((await other.json()).cached).toBe(true);
    expect(chatCompletion).toHaveBeenCalledTimes(1);

    // A new programme is over the limit for user_1.
    authMock.mockResolvedValue({ userId: 'user_1' });
    const over = await importProgramme(post({ text: 'Programa de Química' }));
    expect(over.status).toBe(429);
    expect(chatCompletion).toHaveBeenCalledTimes(1);
  });

  it('sends photos to the vision model with a JSON prompt and the route deadline', async () => {
    chatCompletion.mockResolvedValue(JSON.stringify(PROGRAMME));
    const res = await importProgramme(post({ images: [photo, photo] }));
    expect(res.status).toBe(200);
    const [messages, options] = chatCompletion.mock.calls[0];
    expect(options).toMatchObject({ vision: true, json: true, temperature: 0 });
    expect(options.deadline).toBeGreaterThan(Date.now());
    const parts = messages[1].content as { type: string }[];
    expect(parts.filter((p) => p.type === 'image_url')).toHaveLength(2);
  });

  it('answers 422 when the model returns nothing usable, and 502 when it fails', async () => {
    chatCompletion.mockResolvedValueOnce('{"weeks":[]}');
    expect((await importProgramme(post({ text: 'Hoja en blanco' }))).status).toBe(422);
    chatCompletion.mockRejectedValueOnce(new Error('provider down'));
    expect((await importProgramme(post({ text: 'Otro programa' }))).status).toBe(502);
  });
});
