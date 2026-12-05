/**
 * Persistence layer for study sessions (and, for the materias feature, the
 * user's materias).
 *
 * Where data lives:
 * - After {@link hydrateStorage} succeeds (the app shell's `StorageGate` runs
 *   it for the signed-in user), sessions live in that user's IndexedDB
 *   database. Reads come from an in-memory cache (`lib/storage-cache.ts`) and
 *   writes go to the cache and then, in the background, to the database.
 * - Before hydration, or when IndexedDB cannot open, everything stays in
 *   localStorage under {@link STORAGE_KEY} exactly as before.
 *
 * All reads run through {@link normalizeSession}; writes persist data as
 * provided (normalize on read), stamped with `updatedAt`. Deletes keep a
 * tombstone in IndexedDB so backup imports respect them.
 *
 * Dispatches {@link SESSIONS_UPDATED_EVENT} on every successful write so
 * other components (dashboard, library) can reactively update.
 */

import { StudySession } from "@/lib/types";
import { normalizeSession } from "@/lib/session-utils";
import { materiaResolver } from "@/lib/materia-resolve";
import { canUseStorage, safeGetItem, safeSetItem } from "@/lib/local-storage-guard";
import {
  cacheDelete,
  cacheGet,
  cachePut,
  cacheValues,
  cacheVersion,
  isHydrating,
  MATERIAS_UPDATED_EVENT,
  now,
  SESSIONS_UPDATED_EVENT,
  usingIndexedDb,
  type StoredRecord,
} from "@/lib/storage-cache";

/** localStorage key under which all sessions are stored (fallback mode, and the legacy source of the migration). */
export const STORAGE_KEY = "studere.sessions.v1";

/** localStorage key for materias in fallback mode. */
export const MATERIAS_KEY = "studere.materias.v1";

/**
 * Custom events dispatched on `window` whenever sessions (or materias) are
 * modified, here or in another tab. Listeners can re-read to stay in sync.
 */
export { SESSIONS_UPDATED_EVENT, MATERIAS_UPDATED_EVENT } from "@/lib/storage-cache";

function emit(event: string) {
  if (!canUseStorage()) {
    return;
  }

  window.dispatchEvent(new Event(event));
}

/** Dispatch SESSIONS_UPDATED_EVENT if storage is available. */
function emitSessionsUpdated() {
  emit(SESSIONS_UPDATED_EVENT);
}

function stamp<T extends object>(record: T): T & { updatedAt: string } {
  return { ...record, updatedAt: now() };
}

function sortNewestFirst(sessions: StudySession[]) {
  sessions.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  return sessions;
}

/**
 * Retrieve all stored sessions, normalized.
 * Returns empty array if storage is unavailable, data is corrupt, or no sessions exist.
 */
export function getSessions(): StudySession[] {
  if (isHydrating()) return [];
  if (usingIndexedDb()) {
    const version = cacheVersion();
    if (idbNormalized.version !== version) {
      const raw = cacheValues<StudySession>("sessions");
      idbNormalized = { version, sessions: sortNewestFirst(raw.map((session) => normalizeSession(session))), derived: derivedIds(raw) };
    }
    return withResolvedMaterias(idbNormalized);
  }
  if (!canUseStorage()) return [];
  const raw = safeGetItem(STORAGE_KEY);
  // Pages read sessions many times per load; normalizing a semester of
  // classes each time froze the page for seconds. Reuse the result while the
  // stored text is the same. Callers get their own copies of each session.
  if (raw !== normalizedCache.raw) {
    // Newest first, whatever order they were stored in.
    const list = getRawSessions();
    normalizedCache = { raw, sessions: sortNewestFirst(list.map((session) => normalizeSession(session))), derived: derivedIds(list) };
  }
  return withResolvedMaterias(normalizedCache);
}

type NormalizedSessions = { sessions: StudySession[]; derived: Set<string> };

let normalizedCache: { raw: string | null } & NormalizedSessions = { raw: null, sessions: [], derived: new Set() };
let idbNormalized: { version: number } & NormalizedSessions = { version: -1, sessions: [], derived: new Set() };

/** Classes whose `materiaId` the normalizer derived from the subject text (none stored). */
function derivedIds(raw: StudySession[]): Set<string> {
  return new Set(raw.filter((session) => typeof session.materiaId !== "string").map((session) => session.id));
}

/**
 * Copies of the sessions, with derived materia ids resolved against the
 * stored materias (see `lib/materia-resolve.ts`): a retaken course or a
 * renamed materia must not catch later classes that carry only the subject.
 */
function withResolvedMaterias({ sessions, derived }: NormalizedSessions): StudySession[] {
  const stored = derived.size > 0 ? getCachedMaterias() : [];
  if (stored.length === 0) return sessions.map((session) => ({ ...session }));
  const resolve = materiaResolver(stored);
  return sessions.map((session) =>
    derived.has(session.id)
      ? { ...session, materiaId: resolve(session.course ?? "", session.classDate ?? "") }
      : { ...session },
  );
}

/**
 * Parse the localStorage session list. `null` means the stored text is not a
 * JSON array (corrupt), as opposed to `[]` (nothing stored).
 */
export function readLegacySessionList(): unknown[] | null {
  return readLegacyList(STORAGE_KEY);
}

/** Same as {@link readLegacySessionList}, for the fallback-mode materias ({@link MATERIAS_KEY}). */
export function readLegacyMateriaList(): unknown[] | null {
  return readLegacyList(MATERIAS_KEY);
}

function readLegacyList(key: string): unknown[] | null {
  if (!canUseStorage()) return [];
  const raw = safeGetItem(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Retrieve stored sessions WITHOUT normalizing them.
 *
 * The write path (upsert/patch/delete) must operate on the raw data: read-side
 * filters in {@link normalizeSession} (chat capped at 100 messages, flashcard
 * dedupe, concept/task validation) are meant to shape what the UI sees, not
 * what is persisted. Persisting normalized data would silently strip content
 * on every write — a star toggle would permanently truncate a 150-message
 * chat to 100 messages and delete "duplicate" flashcards the user kept.
 */
function getRawSessions(): StudySession[] {
  if (usingIndexedDb()) return cacheValues<StudySession>("sessions");
  return (readLegacySessionList() ?? []) as StudySession[];
}

/** Every stored session as persisted (not normalized). Used by the backup. */
export function getRawStoredSessions(): StudySession[] {
  if (isHydrating()) return [];
  return getRawSessions();
}

/** Write the full list to localStorage (fallback mode). */
function writeLocalList(sessions: StudySession[]): boolean {
  if (!canUseStorage()) {
    return false;
  }

  const success = safeSetItem(STORAGE_KEY, JSON.stringify(sessions));
  if (!success) {
    console.warn('[Storage] Session data could not be saved — storage full');
    return false;
  }
  emitSessionsUpdated();
  return true;
}

/** Writes are refused while the user's data is still loading (or after a sign-out). */
function blockedByHydration(): boolean {
  if (!isHydrating()) return false;
  console.warn("[Storage] Write ignored: storage is not ready");
  return true;
}

/**
 * Replace all stored sessions with a new array.
 * Values are persisted AS PROVIDED — normalization happens on READ only
 * (see {@link getSessions}). This is intentional: normalizing on write
 * silently strips data (duplicate flashcards, cleared chat histories,
 * emptied action items) and would resurrect content the user deleted.
 * Sessions missing from the new list are deleted.
 *
 * @returns True if the write succeeded, false if it was skipped (no storage
 *          available) or failed (e.g. quota exceeded).
 */
export function saveSessions(sessions: StudySession[]): boolean {
  if (blockedByHydration()) return false;
  const stamped = sessions.map((session) => stamp(session));
  if (usingIndexedDb()) {
    const keep = new Set(stamped.map((session) => session.id));
    const gone = cacheValues<StudySession>("sessions").filter((session) => !keep.has(session.id));
    cacheDelete("sessions", gone.map((session) => session.id));
    cachePut("sessions", stamped);
    emitSessionsUpdated();
    return true;
  }
  return writeLocalList(stamped);
}

/**
 * Insert or update a single session.
 * If a session with the same ID exists, it is replaced.
 * Otherwise, the new session is prepended (most recent first).
 * The session is persisted as provided (normalization happens on read).
 *
 * @returns True if the write succeeded, false if storage was unavailable
 *          or the quota was exceeded (caller should surface the failure).
 */
export function upsertSession(session: StudySession): boolean {
  if (blockedByHydration()) return false;
  const next = stamp(session);
  if (usingIndexedDb()) {
    cachePut("sessions", [next]);
    emitSessionsUpdated();
    return true;
  }
  const sessions = getRawSessions();
  const index = sessions.findIndex((item) => item.id === session.id);

  if (index >= 0) {
    sessions[index] = next;
  } else {
    sessions.unshift(next);
  }

  return writeLocalList(sessions);
}

/**
 * Delete a session by its ID.
 */
export function deleteSession(id: string): StudySession | null {
  if (blockedByHydration()) return null;
  if (usingIndexedDb()) {
    const [removed] = cacheDelete<StudySession>("sessions", [id]);
    emitSessionsUpdated();
    return removed ?? null;
  }
  const all = getRawSessions();
  const removed = all.find((session) => session.id === id) ?? null;
  writeLocalList(all.filter((session) => session.id !== id));
  return removed;
}

/**
 * Put back a session that {@link deleteSession} returned (the "Deshacer"
 * of a delete). Stored as it was; the list is sorted on read.
 */
export function restoreSession(session: StudySession): boolean {
  if (blockedByHydration()) return false;
  if (usingIndexedDb()) {
    if (cacheGet("sessions", session.id)) return true;
    cachePut("sessions", [stamp(session)]);
    emitSessionsUpdated();
    return true;
  }
  const sessions = getRawSessions();
  if (sessions.some((item) => item.id === session.id)) return true;
  return writeLocalList([stamp(session), ...sessions]);
}

/**
 * Retrieve a single session by ID, or null if not found.
 */
export function getSessionById(id: string) {
  return getSessions().find((session) => session.id === id) ?? null;
}

/**
 * Apply a partial update to an existing session.
 * Merges the patch into the RAW stored session (not the normalized view) and
 * saves it as provided (normalization happens on read).
 *
 * @param id - Session ID to patch
 * @param patch - Partial StudySession fields to merge
 * @returns The merged raw session, or null if not found
 */
export function patchSession(id: string, patch: Partial<StudySession>) {
  if (blockedByHydration()) return null;
  if (usingIndexedDb()) {
    const current = cacheGet<StudySession>("sessions", id);
    if (!current) return null;
    const nextSession = stamp({ ...current, ...patch });
    cachePut("sessions", [nextSession]);
    emitSessionsUpdated();
    return nextSession;
  }
  const sessions = getRawSessions();
  const index = sessions.findIndex((session) => session.id === id);

  if (index < 0) {
    return null;
  }

  const nextSession = stamp({
    ...sessions[index],
    ...patch,
  });

  sessions[index] = nextSession;
  return writeLocalList(sessions) ? nextSession : null;
}

// ─── Materias (internal persistence for the materias feature) ──────────────

/**
 * Parse the localStorage materias list (fallback mode). Corrupt → [].
 */
function readLocalMaterias<T extends StoredRecord>(): T[] {
  if (!canUseStorage()) return [];
  const raw = safeGetItem(MATERIAS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed.filter((m) => m && typeof m === "object" && typeof (m as StoredRecord).id === "string") as T[])
      : [];
  } catch {
    return [];
  }
}

function writeLocalMaterias(materias: StoredRecord[]): boolean {
  if (!canUseStorage()) return false;
  if (!safeSetItem(MATERIAS_KEY, JSON.stringify(materias))) return false;
  emit(MATERIAS_UPDATED_EVENT);
  return true;
}

/**
 * Every stored materia, raw (callers normalize on read), in stored order.
 * Reads the IndexedDB cache or, in fallback mode, {@link MATERIAS_KEY}.
 */
export function getCachedMaterias<T extends StoredRecord = StoredRecord>(): T[] {
  if (isHydrating()) return [];
  if (usingIndexedDb()) return cacheValues<T>("materias");
  return readLocalMaterias<T>();
}

/**
 * Insert or replace materias by id (each stamped with `updatedAt`).
 * @returns False when the write was refused or the quota was exceeded.
 */
export function writeMaterias<T extends StoredRecord>(materias: T[]): boolean {
  if (blockedByHydration()) return false;
  const stamped = materias.map((materia) => stamp(materia));
  if (usingIndexedDb()) {
    cachePut("materias", stamped);
    emit(MATERIAS_UPDATED_EVENT);
    return true;
  }
  const list = readLocalMaterias();
  for (const materia of stamped) {
    const index = list.findIndex((item) => item.id === materia.id);
    if (index >= 0) list[index] = materia;
    else list.push(materia);
  }
  return writeLocalMaterias(list);
}

/** Delete a materia by id (tombstoned in IndexedDB). Returns the removed record. */
export function removeMateria<T extends StoredRecord = StoredRecord>(id: string): T | null {
  if (blockedByHydration()) return null;
  if (usingIndexedDb()) {
    const [removed] = cacheDelete<T>("materias", [id]);
    emit(MATERIAS_UPDATED_EVENT);
    return removed ?? null;
  }
  const list = readLocalMaterias<T>();
  const removed = list.find((item) => item.id === id) ?? null;
  writeLocalMaterias(list.filter((item) => item.id !== id));
  return removed;
}

// ─── Backup support (merge without re-stamping) ─────────────────────────────

/** Store sessions exactly as given (keeps `updatedAt`; `deletedAt` records delete). Backup import only. */
export function putSessionsVerbatim(records: StoredRecord[]): void {
  if (records.length === 0 || blockedByHydration()) return;
  if (usingIndexedDb()) {
    cachePut("sessions", records);
  } else {
    const byId = new Map(getRawSessions().map((session) => [session.id, session as StoredRecord]));
    for (const record of records) {
      if (record.deletedAt) byId.delete(record.id);
      else byId.set(record.id, record);
    }
    writeLocalList(Array.from(byId.values()) as StudySession[]);
    return;
  }
  emitSessionsUpdated();
}

/** Store materias exactly as given (keeps `updatedAt`). Backup import only. */
export function putMateriasVerbatim(records: StoredRecord[]): void {
  if (records.length === 0 || blockedByHydration()) return;
  if (usingIndexedDb()) {
    cachePut("materias", records);
    emit(MATERIAS_UPDATED_EVENT);
    return;
  }
  const byId = new Map(readLocalMaterias().map((materia) => [materia.id, materia]));
  for (const record of records) {
    if (record.deletedAt) byId.delete(record.id);
    else byId.set(record.id, record);
  }
  writeLocalMaterias(Array.from(byId.values()));
}
