import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetMemoryStore, consumeQuota, limitsFor, readUsage } from '@/lib/server/rate-limit';

const NOON = new Date('2026-12-03T12:00:00Z');

describe('rate-limit (in-memory store)', () => {
  beforeEach(() => {
    __resetMemoryStore();
    vi.unstubAllEnvs();
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('allows up to the per-user limit and refuses the next call', async () => {
    const { user } = limitsFor('generate');
    for (let i = 0; i < user; i++) {
      const result = await consumeQuota('generate', 'user_a', '1.1.1.1', 1, NOON);
      expect(result.ok).toBe(true);
    }
    const refused = await consumeQuota('generate', 'user_a', '1.1.1.1', 1, NOON);
    expect(refused).toMatchObject({ ok: false, scope: 'user' });
  });

  it('refuses a second account on the same IP once the IP limit is spent', async () => {
    vi.stubEnv('RATE_LIMIT_CHAT_USER', '100');
    vi.stubEnv('RATE_LIMIT_CHAT_IP', '3');
    for (let i = 0; i < 3; i++) await consumeQuota('chat', `user_${i}`, '2.2.2.2', 1, NOON);
    const refused = await consumeQuota('chat', 'user_new', '2.2.2.2', 1, NOON);
    expect(refused).toMatchObject({ ok: false, scope: 'ip' });
    // A different network is unaffected.
    expect((await consumeQuota('chat', 'user_new', '3.3.3.3', 1, NOON)).ok).toBe(true);
  });

  it('lets a campus network import programmes for many students (programme: 3 per user, 60 per IP)', async () => {
    expect(limitsFor('programme')).toEqual({ user: 3, ip: 60 });
    // Twenty students behind one university IP, three imports each.
    for (let student = 0; student < 20; student++) {
      for (let i = 0; i < 3; i++) {
        expect((await consumeQuota('programme', `student_${student}`, '10.0.0.1', 1, NOON)).ok).toBe(true);
      }
    }
    expect(await consumeQuota('programme', 'student_new', '10.0.0.1', 1, NOON)).toMatchObject({ ok: false, scope: 'ip' });
    vi.stubEnv('RATE_LIMIT_PROGRAMME_IP', '6');
    expect(limitsFor('programme').ip).toBe(6);
  });

  it('enforces the global ceiling across users and IPs', async () => {
    vi.stubEnv('RATE_LIMIT_GLOBAL_DAILY', '2');
    expect((await consumeQuota('chat', 'a', '1', 1, NOON)).ok).toBe(true);
    expect((await consumeQuota('chat', 'b', '2', 1, NOON)).ok).toBe(true);
    expect(await consumeQuota('chat', 'c', '3', 1, NOON)).toMatchObject({ ok: false, scope: 'global' });
  });

  it('a refused call does not use up the shared IP or global quota', async () => {
    vi.stubEnv('RATE_LIMIT_CHAT_USER', '1');
    vi.stubEnv('RATE_LIMIT_CHAT_IP', '5');
    vi.stubEnv('RATE_LIMIT_GLOBAL_DAILY', '5');
    expect((await consumeQuota('chat', 'spammer', '9.9.9.9', 1, NOON)).ok).toBe(true);
    for (let i = 0; i < 20; i++) {
      expect((await consumeQuota('chat', 'spammer', '9.9.9.9', 1, NOON)).ok).toBe(false);
    }
    // A classmate on the same network, and anyone else, can still use the demo.
    expect((await consumeQuota('chat', 'classmate', '9.9.9.9', 1, NOON)).ok).toBe(true);
    expect((await consumeQuota('chat', 'other', '8.8.8.8', 1, NOON)).ok).toBe(true);
  });

  it('weighs a generation as several calls against the global ceiling', async () => {
    vi.stubEnv('RATE_LIMIT_GLOBAL_DAILY', '5');
    expect((await consumeQuota('generate', 'a', '1', 1, NOON)).ok).toBe(true);
    expect(await consumeQuota('generate', 'b', '2', 1, NOON)).toMatchObject({ ok: false, scope: 'global' });
  });

  it('starts a fresh quota on the next UTC day', async () => {
    vi.stubEnv('RATE_LIMIT_EVALUATE_USER', '1');
    await consumeQuota('evaluate', 'u', 'ip', 1, NOON);
    expect((await consumeQuota('evaluate', 'u', 'ip', 1, NOON)).ok).toBe(false);
    const tomorrow = new Date('2026-12-04T00:30:00Z');
    expect((await consumeQuota('evaluate', 'u', 'ip', 1, tomorrow)).ok).toBe(true);
  });

  it('reports remaining usage without charging', async () => {
    const before = await readUsage('u', 'ip', NOON);
    await consumeQuota('chat', 'u', 'ip', 1, NOON);
    const after = await readUsage('u', 'ip', NOON);
    expect(after.chat.used).toBe(1);
    expect(after.chat.remaining).toBe(before.chat.remaining - 1);
    expect((await readUsage('u', 'ip', NOON)).chat.used).toBe(1);
  });
});

describe('rate-limit (Upstash store)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('fails closed when the counter store is unreachable', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await consumeQuota('chat', 'u', 'ip', 1, NOON);
    expect(result).toMatchObject({ ok: false, scope: 'global' });
  });

  it('sends INCRBY + EXPIRE for user, IP and global keys in one pipeline', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ result: 1 }, { result: 1 }, { result: 1 }, { result: 1 }, { result: 4 }, { result: 1 }])),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await consumeQuota('generate', 'u', 'ip', 1, NOON);
    expect(result.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://redis.example/pipeline');
    const commands = JSON.parse(init.body);
    expect(commands.map((c: unknown[]) => c[0])).toEqual(['INCRBY', 'EXPIRE', 'INCRBY', 'EXPIRE', 'INCRBY', 'EXPIRE']);
    expect(commands[0][1]).toBe('studere:2026-12-03:generate:user:u');
    expect(commands[4]).toEqual(['INCRBY', 'studere:2026-12-03:global', 4]);
  });
});
