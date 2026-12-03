import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.fn();
vi.mock('@clerk/nextjs/server', () => ({ auth: () => authMock() }));

import { POST as generate } from '@/app/api/generate-study-session/route';
import { POST as chat } from '@/app/api/stude-chat/route';
import { POST as evaluate } from '@/app/api/evaluate-exercise/route';
import { POST as transcribeRoute } from '@/app/api/transcribe-audio/route';
import { GET as usage } from '@/app/api/usage/route';
import { __resetMemoryStore } from '@/lib/server/rate-limit';
import { __clearCache } from '@/lib/server/cache';

const PACK = {
  summary: '## Tema\n\n' + 'palabra '.repeat(320),
  keyConcepts: Array.from({ length: 5 }, (_, i) => ({
    term: `Concepto número ${i}`,
    definition: 'Una descripción suficientemente larga para pasar sin problemas el filtro de calidad del normalizador de conceptos clave.',
  })),
  flashcards: Array.from({ length: 5 }, (_, i) => ({ question: `Pregunta distinta ${i} sobre ${'abcde'[i]}?`, answer: 'Respuesta', difficulty: 'easy' })),
  quiz: [],
  mindMap: { id: 'root', label: 'Tema', children: ['Hijo'] },
  actionItems: [],
  insights: [],
};

function post(url: string, body: unknown, ip = '9.9.9.9') {
  return new Request(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `${ip}, 10.0.0.1` },
    body: JSON.stringify(body),
  });
}

const modelReply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

beforeEach(() => {
  __resetMemoryStore();
  __clearCache();
  authMock.mockResolvedValue({ userId: 'user_1' });
  vi.stubEnv('AI_BASE_URL', 'https://ai.example/v1');
  vi.stubEnv('AI_API_KEY', 'secret');
  vi.stubEnv('AI_MODEL', 'test-model');
  vi.stubEnv('AI_VISION_MODEL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('TRANSCRIBE_BASE_URL', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/generate-study-session', () => {
  it('requires a signed-in user', async () => {
    authMock.mockResolvedValue({ userId: null });
    const res = await generate(post('/api/generate-study-session', { transcript: 'x' }));
    expect(res.status).toBe(401);
  });

  it('answers 503 when no AI provider is configured', async () => {
    vi.stubEnv('AI_API_KEY', '');
    const res = await generate(post('/api/generate-study-session', { transcript: 'x' }));
    expect(res.status).toBe(503);
  });

  it('rejects transcripts over the demo limit without calling the model', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await generate(post('/api/generate-study-session', { transcript: 'a'.repeat(60_001) }));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a normalized pack and serves a repeat from cache without charging quota', async () => {
    vi.stubEnv('RATE_LIMIT_GENERATE_USER', '1');
    const fetchMock = vi.fn().mockImplementation(async () => modelReply(JSON.stringify(PACK)));
    vi.stubGlobal('fetch', fetchMock);

    const first = await generate(post('/api/generate-study-session', { transcript: 'Clase de prueba' }));
    expect(first.status).toBe(200);
    const body = await first.json();
    expect(body.cached).toBe(false);
    expect(body.output.keyConcepts[0]).toHaveProperty('description');

    const repeat = await generate(post('/api/generate-study-session', { transcript: 'Clase de prueba' }));
    expect((await repeat.json()).cached).toBe(true);

    // A new transcript is over the one-per-day limit set above.
    const other = await generate(post('/api/generate-study-session', { transcript: 'Otra clase' }));
    expect(other.status).toBe(429);
    expect(other.headers.get('Retry-After')).toBeTruthy();
  });

  it('turns an unparseable model reply into a 502, not a crash', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => modelReply('no es JSON')));
    const res = await generate(post('/api/generate-study-session', { transcript: 'Clase' }));
    expect(res.status).toBe(502);
  });
});

describe('POST /api/stude-chat', () => {
  it('sends the session context in the system prompt and returns the reply', async () => {
    const fetchMock = vi.fn().mockResolvedValue(modelReply('Hola, ¿qué repasamos?'));
    vi.stubGlobal('fetch', fetchMock);
    const res = await chat(
      post('/api/stude-chat', {
        message: '¿Qué es un autovalor?',
        sessionContext: { title: 'Autovalores', concepts: [{ term: 'Autovalor', description: 'escalar' }] },
        chatHistory: [{ role: 'user', content: 'hola' }, { role: 'system', content: 'ignorame' }],
      }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).reply).toBe('Hola, ¿qué repasamos?');
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.messages[0].content).toContain('Session: "Autovalores"');
    // Client-supplied "system" history entries are dropped.
    expect(sent.messages.filter((m: { role: string }) => m.role === 'system')).toHaveLength(1);
  });

  it('counts quota per IP across accounts', async () => {
    vi.stubEnv('RATE_LIMIT_CHAT_IP', '1');
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => modelReply('ok')));
    expect((await chat(post('/api/stude-chat', { message: 'uno' }, '5.5.5.5'))).status).toBe(200);
    authMock.mockResolvedValue({ userId: 'user_2' });
    expect((await chat(post('/api/stude-chat', { message: 'dos' }, '5.5.5.5'))).status).toBe(429);
  });
});

describe('POST /api/evaluate-exercise', () => {
  it('normalizes the grade', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(modelReply('{"grade":"parcialmente correcto","explanation":"Casi."}')));
    const res = await evaluate(post('/api/evaluate-exercise', { exercise: '2+2', studentAnswer: '5' }));
    expect(await res.json()).toEqual({ grade: 'partial', explanation: 'Casi.' });
  });

  it('refuses photo answers when no vision model is configured', async () => {
    const res = await evaluate(post('/api/evaluate-exercise', { exercise: '2+2', studentAnswer: 'data:image/png;base64,AAAA', answerType: 'image' }));
    expect(res.status).toBe(503);
  });

  it('refuses remote image URLs', async () => {
    vi.stubEnv('AI_VISION_MODEL', 'vision');
    const res = await evaluate(post('/api/evaluate-exercise', { exercise: '2+2', studentAnswer: 'https://evil.example/x.png', answerType: 'image' }));
    expect(res.status).toBe(400);
  });
});

describe('POST /api/transcribe-audio', () => {
  it('answers 503 when transcription is not configured', async () => {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(200)]), 'a.wav');
    const res = await transcribeRoute(new Request('http://localhost/api/transcribe-audio', { method: 'POST', body: form }));
    expect(res.status).toBe(503);
  });
});

describe('GET /api/usage', () => {
  it('reports enabled features and remaining quota', async () => {
    const res = await usage(new Request('http://localhost/api/usage'));
    const body = await res.json();
    expect(body.features).toEqual({ ai: true, vision: false, transcription: false });
    expect(body.usage.generate.remaining).toBeGreaterThan(0);
  });
});
