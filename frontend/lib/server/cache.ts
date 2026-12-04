import { createHash } from "node:crypto";

/**
 * Small in-process TTL cache for model replies.
 *
 * Generation and transcription results are content-addressed: the same
 * transcript always yields the same pack, so a repeat costs nothing and is
 * not charged against the caller's quota. On serverless this only helps
 * within a warm instance, which is fine — it is a saving, not a guarantee.
 */
const MAX_ENTRIES = 300;
const entries = new Map<string, { value: unknown; expiresAt: number }>();

export function cacheKey(...parts: unknown[]): string {
  const hash = createHash("sha256");
  for (const part of parts) hash.update(typeof part === "string" ? part : JSON.stringify(part ?? null));
  return hash.digest("hex");
}

export function cacheGet<T>(key: string): T | null {
  const entry = entries.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    entries.delete(key);
    return null;
  }
  return entry.value as T;
}

export function cacheSet(key: string, value: unknown, ttlSeconds: number) {
  if (entries.size >= MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest !== undefined) entries.delete(oldest);
  }
  entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export function __clearCache() {
  entries.clear();
}
