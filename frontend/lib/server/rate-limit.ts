/**
 * Daily usage quotas for the AI endpoints.
 *
 * Every AI call is charged against three counters for the current UTC day:
 *   - the signed-in Clerk user   (one person, however many networks)
 *   - the client IP              (one network, however many accounts)
 *   - a global counter           (hard ceiling on what the demo can cost)
 * A request is refused as soon as any one of them is over its limit.
 *
 * Counters live in Upstash Redis when UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN (or KV_REST_API_URL and KV_REST_API_TOKEN, as
 * Vercel's Upstash integration names them) are set. Without them they live in process
 * memory, which is right for local development and wrong for serverless
 * production: every cold start would hand out a fresh quota.
 */

export type UsageKind = "generate" | "chat" | "evaluate" | "transcribe" | "board" | "programme";

type Limits = { user: number; ip: number };

/** Per-day limits. Transcription is counted in chunks of ~100 s of audio. */
const DEFAULT_LIMITS: Record<UsageKind, Limits> = {
  generate: { user: 5, ip: 10 },
  chat: { user: 40, ip: 80 },
  evaluate: { user: 15, ip: 30 },
  transcribe: { user: 20, ip: 40 },
  board: { user: 20, ip: 40 },
  // A programme is imported once per materia; the result is cached by content.
  // The IP limit is high because a whole campus can share one address.
  programme: { user: 3, ip: 60 },
};

const DEFAULT_GLOBAL_DAILY = 500;

/** How much each kind weighs against the global ceiling. */
const GLOBAL_WEIGHT: Record<UsageKind, number> = {
  generate: 4, // up to four model calls with the quality pass
  chat: 1,
  evaluate: 1,
  transcribe: 1,
  board: 1,
  programme: 2, // up to four photos or a long programme in one call
};

function readInt(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function limitsFor(kind: UsageKind): Limits {
  const upper = kind.toUpperCase();
  return {
    user: readInt(`RATE_LIMIT_${upper}_USER`, DEFAULT_LIMITS[kind].user),
    ip: readInt(`RATE_LIMIT_${upper}_IP`, DEFAULT_LIMITS[kind].ip),
  };
}

function globalLimit(): number {
  return readInt("RATE_LIMIT_GLOBAL_DAILY", DEFAULT_GLOBAL_DAILY);
}

function dayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function secondsUntilUtcMidnight(now = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

// ---------------------------------------------------------------------------
// Stores
// ---------------------------------------------------------------------------

interface CounterStore {
  /** Add `amount` to each key and return the new totals, in order. */
  incr(keys: string[], amount: number[], ttlSeconds: number): Promise<number[]>;
  get(keys: string[]): Promise<number[]>;
}

const memory = new Map<string, { value: number; expiresAt: number }>();

const memoryStore: CounterStore = {
  async incr(keys, amounts, ttlSeconds) {
    const now = Date.now();
    return keys.map((key, i) => {
      const entry = memory.get(key);
      const live = entry && entry.expiresAt > now ? entry.value : 0;
      const value = live + amounts[i];
      memory.set(key, { value, expiresAt: now + ttlSeconds * 1000 });
      return value;
    });
  },
  async get(keys) {
    const now = Date.now();
    return keys.map((key) => {
      const entry = memory.get(key);
      return entry && entry.expiresAt > now ? entry.value : 0;
    });
  },
};

function upstashStore(url: string, token: string): CounterStore {
  async function pipeline(commands: (string | number)[][]): Promise<unknown[]> {
    const res = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Upstash returned ${res.status}`);
    const data = (await res.json()) as { result?: unknown; error?: string }[];
    return data.map((entry) => {
      if (entry.error) throw new Error(entry.error);
      return entry.result;
    });
  }

  return {
    async incr(keys, amounts, ttlSeconds) {
      const commands: (string | number)[][] = [];
      keys.forEach((key, i) => {
        commands.push(["INCRBY", key, amounts[i]]);
        commands.push(["EXPIRE", key, ttlSeconds]);
      });
      const results = await pipeline(commands);
      return keys.map((_, i) => Number(results[i * 2]) || 0);
    },
    async get(keys) {
      const results = await pipeline([["MGET", ...keys]]);
      const values = (results[0] as (string | null)[]) ?? [];
      return keys.map((_, i) => Number(values[i]) || 0);
    },
  };
}

function store(): CounterStore {
  // KV_REST_API_* is what Vercel's Upstash integration sets on the project.
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? upstashStore(url, token) : memoryStore;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export type QuotaResult =
  | { ok: true; remaining: number }
  | { ok: false; scope: "user" | "ip" | "global"; retryAfterSeconds: number };

function keysFor(kind: UsageKind, userId: string, ip: string, day: string) {
  return [`studere:${day}:${kind}:user:${userId}`, `studere:${day}:${kind}:ip:${ip}`, `studere:${day}:global`];
}

/**
 * Charge `units` of `kind` to this user and IP. Counters are incremented
 * first and compared after, so two simultaneous requests cannot both slip
 * under the limit. A refused request is given back right away, so it never
 * eats into the IP or global quota that other people share.
 */
export async function consumeQuota(
  kind: UsageKind,
  userId: string,
  ip: string,
  units = 1,
  now = new Date(),
): Promise<QuotaResult> {
  const limits = limitsFor(kind);
  const ttl = secondsUntilUtcMidnight(now);
  const keys = keysFor(kind, userId, ip, dayKey(now));

  let totals: number[];
  try {
    totals = await store().incr(keys, [units, units, units * GLOBAL_WEIGHT[kind]], ttl);
  } catch (error) {
    // The quota store being down must not turn the demo into an open
    // faucet: fail closed.
    console.error("[rate-limit] counter store failed", error);
    return { ok: false, scope: "global", retryAfterSeconds: 60 };
  }

  const [userTotal, ipTotal, globalTotal] = totals;
  const scope: "user" | "ip" | "global" | null =
    globalTotal > globalLimit() ? "global" : userTotal > limits.user ? "user" : ipTotal > limits.ip ? "ip" : null;
  if (scope) {
    // Give the units back: a refused call must not drain the IP and global
    // counters that other people share (one user spamming 429s would
    // otherwise shut the demo for a whole campus, or for everyone).
    await store()
      .incr(keys, [-units, -units, -units * GLOBAL_WEIGHT[kind]], ttl)
      .catch((error) => console.error("[rate-limit] rollback failed", error));
    return { ok: false, scope, retryAfterSeconds: ttl };
  }

  return { ok: true, remaining: Math.max(0, Math.min(limits.user - userTotal, limits.ip - ipTotal)) };
}

/** Remaining units per kind for this user and IP, without charging anything. */
export async function readUsage(userId: string, ip: string, now = new Date()) {
  const day = dayKey(now);
  const kinds = Object.keys(DEFAULT_LIMITS) as UsageKind[];
  const keys = kinds.flatMap((kind) => keysFor(kind, userId, ip, day).slice(0, 2));
  const values = await store().get(keys);
  return Object.fromEntries(
    kinds.map((kind, i) => {
      const limits = limitsFor(kind);
      const used = Math.max(values[i * 2], 0);
      const usedByIp = Math.max(values[i * 2 + 1], 0);
      return [
        kind,
        {
          limit: limits.user,
          used,
          remaining: Math.max(0, Math.min(limits.user - used, limits.ip - usedByIp)),
        },
      ];
    }),
  ) as Record<UsageKind, { limit: number; used: number; remaining: number }>;
}

export function quotaMessage(result: Extract<QuotaResult, { ok: false }>): string {
  if (result.scope === "global") {
    return "La demo llegó a su límite de uso por hoy. Volvé a probar mañana.";
  }
  if (result.scope === "ip") {
    return "Se alcanzó el límite diario de la demo desde esta red. Volvé a probar mañana.";
  }
  return "Llegaste al límite diario de la demo para esta función. Se renueva todos los días a las 00:00 UTC (21:00 en Uruguay).";
}

/** Test hook: wipe the in-memory counters. */
export function __resetMemoryStore() {
  memory.clear();
}
