/**
 * Analytics persistence layer — quiz and flashcard attempt history, plus
 * per-item attempts.
 *
 * After hydration the attempts live in the user's IndexedDB "attempts" store,
 * one {@link AttemptRecord} per attempt (read from the in-memory cache, written
 * through). Before hydration, or when IndexedDB cannot open, they stay in
 * localStorage under the keys below, as before. No cap on history in
 * IndexedDB; in localStorage a list grows to at most {@link FALLBACK_CAPS}
 * attempts (newest kept), so quiz use cannot fill the ~5 MB shared with the
 * classes. A list already longer is never cut: it just stops growing.
 *
 * Dispatches {@link ANALYTICS_UPDATED_EVENT} on writes for reactive UI updates.
 */

import { QuizAttempt, FlashcardAttempt, ItemAttempt } from "@/lib/types";
import { canUseStorage, safeGetItem, safeSetItem } from "@/lib/local-storage-guard";
import { ANALYTICS_UPDATED_EVENT, cacheDelete, cachePut, cacheTombstone, cacheValues, cacheVersion, isHydrating, now, usingIndexedDb } from "@/lib/storage-cache";

const QUIZ_KEY = "studere.quiz-attempts.v1";
const FLASHCARD_KEY = "studere.flashcard-attempts.v1";
const ITEM_KEY = "studere.item-attempts.v1";

/** @internal — legacy localStorage keys (fallback mode and migration source). */
export { QUIZ_KEY, FLASHCARD_KEY, ITEM_KEY };

/** Custom event dispatched on successful analytics write. */
export { ANALYTICS_UPDATED_EVENT } from "@/lib/storage-cache";

export type AttemptType = "quiz" | "flashcard" | "item";
type AttemptOf = { quiz: QuizAttempt; flashcard: FlashcardAttempt; item: ItemAttempt };

/** One attempt as stored in IndexedDB (and in backups). */
export type AttemptRecord<K extends AttemptType = AttemptType> = {
  id: string;
  type: K;
  /** Sort key: history order within a type. */
  seq: number;
  attempt: AttemptOf[K];
  updatedAt?: string;
};

/**
 * How many attempts of each type localStorage fallback mode keeps (newest
 * last). Quiz and flashcard history used the 200 cap before IndexedDB; item
 * attempts were uncapped then, and get a larger cap here (~250 KB).
 */
export const FALLBACK_CAPS: Record<AttemptType, number> = { quiz: 200, flashcard: 200, item: 2000 };

/**
 * How long a fallback list may be after a write: the cap, or the list's
 * current length when it is already longer (stored before the cap). A
 * longer list stops growing but is never cut down.
 */
function fallbackLimit(type: AttemptType, currentLength: number): number {
  return Math.max(FALLBACK_CAPS[type], currentLength);
}

export const LEGACY_ATTEMPT_KEYS: Record<AttemptType, string> = {
  quiz: QUIZ_KEY,
  flashcard: FLASHCARD_KEY,
  item: ITEM_KEY,
};

function emitAnalyticsUpdated() {
  if (!canUseStorage()) return;
  window.dispatchEvent(new Event(ANALYTICS_UPDATED_EVENT));
}

/** 53-bit string hash (cyrb53): stable ids for attempts that never had one. */
function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Records for a list of id-less attempts (legacy localStorage, fallback-mode
 * backups). Ids derive from the content plus its occurrence number, so
 * running this twice on the same list yields the same ids (idempotent
 * migration) while two identical attempts in one list stay two records.
 */
export function legacyAttemptRecords<K extends AttemptType>(type: K, attempts: AttemptOf[K][]): AttemptRecord<K>[] {
  const seen = new Map<string, number>();
  return attempts.map((attempt, index) => {
    const base = hash(JSON.stringify(attempt));
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return { id: `${type}:${base}:${occurrence}`, type, seq: index, attempt };
  });
}

let lastSeq = 0;
function nextSeq(): number {
  lastSeq = Math.max(Date.now() * 1000, lastSeq + 1);
  return lastSeq;
}

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

let idbView: { version: number; byType: Record<AttemptType, unknown[]> } | null = null;

function idbAttempts<K extends AttemptType>(type: K): AttemptOf[K][] {
  const version = cacheVersion();
  if (!idbView || idbView.version !== version) {
    const byType: Record<AttemptType, AttemptRecord[]> = { quiz: [], flashcard: [], item: [] };
    for (const record of cacheValues<AttemptRecord>("attempts")) {
      if (record && byType[record.type] && record.attempt) byType[record.type].push(record);
    }
    idbView = {
      version,
      byType: {
        quiz: byType.quiz.sort((a, b) => a.seq - b.seq).map((r) => r.attempt),
        flashcard: byType.flashcard.sort((a, b) => a.seq - b.seq).map((r) => r.attempt),
        item: byType.item.sort((a, b) => a.seq - b.seq).map((r) => r.attempt),
      },
    };
  }
  return idbView.byType[type] as AttemptOf[K][];
}

/** Parse a legacy localStorage attempt list. `null` = corrupt (not a JSON array). */
export function readLegacyAttempts<K extends AttemptType>(type: K): AttemptOf[K][] | null {
  if (!canUseStorage()) return [];
  const raw = safeGetItem(LEGACY_ATTEMPT_KEYS[type]);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AttemptOf[K][]) : null;
  } catch {
    return null;
  }
}

function readAttempts<K extends AttemptType>(type: K): AttemptOf[K][] {
  if (isHydrating()) return [];
  if (usingIndexedDb()) return idbAttempts(type).slice();
  return readLegacyAttempts(type) ?? [];
}

function appendAttempt<K extends AttemptType>(type: K, attempt: AttemptOf[K]) {
  if (isHydrating()) return;
  if (usingIndexedDb()) {
    const record: AttemptRecord<K> = { id: `${type}:${randomId()}`, type, seq: nextSeq(), attempt, updatedAt: now() };
    cachePut("attempts", [record]);
    emitAnalyticsUpdated();
    return;
  }
  if (!canUseStorage()) return;
  const attempts = readAttempts(type);
  const limit = fallbackLimit(type, attempts.length);
  attempts.push(attempt);
  if (safeSetItem(LEGACY_ATTEMPT_KEYS[type], JSON.stringify(attempts.slice(-limit)))) {
    emitAnalyticsUpdated();
  }
}

/** Every attempt as a stored record (ids included). Used by the backup. */
export function getAttemptRecords(): AttemptRecord[] {
  if (isHydrating()) return [];
  if (usingIndexedDb()) return cacheValues<AttemptRecord>("attempts");
  return [
    ...legacyAttemptRecords("quiz", readAttempts("quiz")),
    ...legacyAttemptRecords("flashcard", readAttempts("flashcard")),
    ...legacyAttemptRecords("item", readAttempts("item")),
  ];
}

/**
 * Add attempt records whose ids are not stored yet (backup import).
 * @returns How many were actually kept (in fallback mode, at most what the cap leaves room for).
 */
export function mergeAttemptRecords(records: AttemptRecord[]): number {
  if (isHydrating()) return 0;
  const known = new Set(getAttemptRecords().map((record) => record.id));
  // A tombstoned id was deleted here on purpose (e.g. replaced by the dev seed).
  const fresh = records.filter(
    (record) => !known.has(record.id) && !(usingIndexedDb() && cacheTombstone("attempts", record.id)),
  );
  if (fresh.length === 0) return 0;
  let kept = 0;
  if (usingIndexedDb()) {
    cachePut("attempts", fresh);
    kept = fresh.length;
  } else if (canUseStorage()) {
    for (const type of ["quiz", "flashcard", "item"] as const) {
      const add = fresh.filter((record) => record.type === type).sort((a, b) => a.seq - b.seq);
      if (add.length === 0) continue;
      const existing = readAttempts(type);
      const limit = fallbackLimit(type, existing.length);
      const list = [...existing, ...add.map((record) => record.attempt)].slice(-limit);
      // The newest are kept: the added ones that fit in the limit.
      if (safeSetItem(LEGACY_ATTEMPT_KEYS[type], JSON.stringify(list))) kept += Math.min(add.length, limit);
    }
  }
  emitAnalyticsUpdated();
  return kept;
}

/**
 * Replace the quiz and flashcard history (dev seed only). Item attempts are kept.
 */
export function replaceAggregateAttempts(quiz: QuizAttempt[], flashcard: FlashcardAttempt[]) {
  if (isHydrating()) return;
  if (usingIndexedDb()) {
    const old = cacheValues<AttemptRecord>("attempts").filter((r) => r.type === "quiz" || r.type === "flashcard");
    cacheDelete("attempts", old.map((r) => r.id));
    cachePut("attempts", [
      ...quiz.map((attempt): AttemptRecord => ({ id: `quiz:${randomId()}`, type: "quiz", seq: nextSeq(), attempt, updatedAt: now() })),
      ...flashcard.map((attempt): AttemptRecord => ({ id: `flashcard:${randomId()}`, type: "flashcard", seq: nextSeq(), attempt, updatedAt: now() })),
    ]);
  } else {
    if (!canUseStorage()) return;
    safeSetItem(QUIZ_KEY, JSON.stringify(quiz));
    safeSetItem(FLASHCARD_KEY, JSON.stringify(flashcard));
  }
  emitAnalyticsUpdated();
}

/**
 * Retrieve all stored quiz attempts.
 * Returns empty array if storage is unavailable or data is corrupt.
 */
export function getQuizAttempts(): QuizAttempt[] {
  return readAttempts("quiz");
}

/** Append a quiz attempt to the history. */
export function saveQuizAttempt(attempt: QuizAttempt) {
  appendAttempt("quiz", attempt);
}

/**
 * Retrieve all stored flashcard attempts.
 * Returns empty array if storage is unavailable or data is corrupt.
 */
export function getFlashcardAttempts(): FlashcardAttempt[] {
  return readAttempts("flashcard");
}

/** Append a flashcard attempt to the history. */
export function saveFlashcardAttempt(attempt: FlashcardAttempt) {
  appendAttempt("flashcard", attempt);
}

/**
 * Retrieve per-item attempts, optionally for one session.
 * Returns empty array if storage is unavailable or data is corrupt.
 */
export function getItemAttempts(sessionId?: string): ItemAttempt[] {
  const all = readAttempts("item");
  return sessionId === undefined ? all : all.filter((a) => a.sessionId === sessionId);
}

/** Append a per-item attempt. Not capped in IndexedDB: item history feeds per-item stats. */
export function saveItemAttempt(attempt: ItemAttempt) {
  appendAttempt("item", attempt);
}
