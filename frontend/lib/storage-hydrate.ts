/**
 * Loads the signed-in user's data from IndexedDB into the storage cache, and
 * moves this browser's legacy localStorage data into that user's database.
 *
 * Migration rules (no class may be lost or duplicated):
 * - Records are written by id, so running the migration again is harmless;
 *   attempts without ids get content-derived ids (see `legacyAttemptRecords`).
 * - A legacy record never overwrites a newer copy (or a deletion) already in
 *   the database.
 * - A legacy key is removed only after every one of its records was written.
 *   A corrupt key (not a JSON array) or an entry without an id keeps its key.
 * - Whoever signs in first on a browser receives that browser's legacy data
 *   (documented spec decision); the next account finds the keys gone.
 *
 * If IndexedDB cannot open or read, the app keeps working on localStorage.
 */

import { openUserDb, requestPersistence, type UserDb } from "@/lib/db";
import {
  beginHydration,
  cacheAdopt,
  cacheGet,
  cacheTombstone,
  finishHydration,
  hydratedUserId,
  installCache,
  isNewer,
  now,
  storageMode,
  type Collection,
  type StorageMode,
  type StoredRecord,
} from "@/lib/storage-cache";
import { readLegacySessionList, SESSIONS_UPDATED_EVENT, STORAGE_KEY, MATERIAS_UPDATED_EVENT } from "@/lib/storage";
import {
  ANALYTICS_UPDATED_EVENT,
  LEGACY_ATTEMPT_KEYS,
  legacyAttemptRecords,
  readLegacyAttempts,
  type AttemptType,
} from "@/lib/analytics-storage";

export { isStorageReady } from "@/lib/storage-cache";

let inflight: { userId: string; promise: Promise<StorageMode> } | null = null;

/**
 * Get storage ready for `userId`. Runs once per user per page load; calling
 * it again for the same user returns the same promise.
 */
export function hydrateStorage(userId: string): Promise<StorageMode> {
  if (inflight && inflight.userId === userId && hydratedUserId() === userId) return inflight.promise;
  const promise = hydrate(userId);
  inflight = { userId, promise };
  return promise;
}

function emitAll() {
  if (typeof window === "undefined") return;
  for (const event of [SESSIONS_UPDATED_EVENT, ANALYTICS_UPDATED_EVENT, MATERIAS_UPDATED_EVENT]) {
    window.dispatchEvent(new Event(event));
  }
}

async function hydrate(userId: string): Promise<StorageMode> {
  beginHydration(userId);
  const settle = (mode: StorageMode): StorageMode => {
    // A newer hydration (another account) took over: leave its state alone.
    if (hydratedUserId() !== userId) return storageMode();
    finishHydration(mode);
    emitAll();
    return mode;
  };

  const db = await openUserDb(userId);
  if (!db) return settle("localstorage");

  let rows: [StoredRecord[], StoredRecord[], StoredRecord[]];
  try {
    rows = await Promise.all([
      db.getAll<StoredRecord>("sessions"),
      db.getAll<StoredRecord>("materias"),
      db.getAll<StoredRecord>("attempts"),
    ]);
  } catch (error) {
    console.error("[Storage] Could not read IndexedDB, using localStorage", error);
    return settle("localstorage");
  }
  if (hydratedUserId() !== userId) return storageMode();

  installCache(db, { sessions: rows[0], materias: rows[1], attempts: rows[2] });
  try {
    await migrateLegacy(db);
  } catch (error) {
    // Keys are only removed after their writes resolved, so nothing is lost.
    console.error("[Storage] Legacy migration stopped early", error);
  }
  const mode = settle("indexeddb");
  if (mode === "indexeddb") void requestPersistence();
  return mode;
}

type Batch = { key: string; collection: Collection; records: StoredRecord[]; complete: boolean };

function hasId(value: unknown): value is StoredRecord {
  return !!value && typeof value === "object" && typeof (value as StoredRecord).id === "string";
}

/** Legacy records that should be written: absent here, or newer than what is here. */
function wanted(collection: Collection, records: StoredRecord[]): StoredRecord[] {
  return records
    .filter((record) => {
      const existing = cacheGet(collection, record.id) ?? cacheTombstone(collection, record.id);
      return !existing || isNewer(record, existing);
    })
    .map((record) => (record.updatedAt ? record : { ...record, updatedAt: now() }));
}

function removeKey(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Blocked storage: the key stays and the next load migrates it again (idempotent).
  }
}

async function migrateLegacy(db: UserDb): Promise<void> {
  if (typeof window === "undefined") return;
  const batches: Batch[] = [];
  const present = (key: string) => {
    try {
      return window.localStorage.getItem(key) !== null;
    } catch {
      return false;
    }
  };

  if (present(STORAGE_KEY)) {
    const list = readLegacySessionList();
    if (list === null) {
      console.warn("[Storage] Legacy session list is corrupt; leaving it in place");
    } else {
      const valid = list.filter(hasId);
      batches.push({ key: STORAGE_KEY, collection: "sessions", records: wanted("sessions", valid), complete: valid.length === list.length });
    }
  }

  for (const type of Object.keys(LEGACY_ATTEMPT_KEYS) as AttemptType[]) {
    const key = LEGACY_ATTEMPT_KEYS[type];
    if (!present(key)) continue;
    const list = readLegacyAttempts(type);
    if (list === null) continue;
    batches.push({ key, collection: "attempts", records: wanted("attempts", legacyAttemptRecords(type, list)), complete: true });
  }

  if (batches.length === 0) return;

  const results = await Promise.allSettled(
    batches.map((batch) => {
      // On screen for this visit whatever the write does; the key stays if it fails.
      cacheAdopt(batch.collection, batch.records);
      if (batch.records.length === 0) return Promise.resolve();
      return Promise.resolve().then(() => db.putMany(batch.collection, batch.records));
    }),
  );

  let allDone = true;
  results.forEach((result, index) => {
    const batch = batches[index];
    if (result.status === "fulfilled" && batch.complete) {
      removeKey(batch.key);
    } else {
      allDone = false;
      if (result.status === "rejected") console.error(`[Storage] Migration of ${batch.key} failed; key kept`, result.reason);
    }
  });

  if (allDone) {
    try {
      const meta = await db.getAll<StoredRecord>("meta");
      if (!meta.some((record) => record.id === "migrated")) await db.put("meta", { id: "migrated", at: now() });
    } catch {
      // The marker is informational; the data itself is already written.
    }
  }
}
