/**
 * Loads the signed-in user's data from IndexedDB into the storage cache, and
 * moves this browser's legacy localStorage data into that user's database.
 *
 * Migration rules (no class may be lost or duplicated):
 * - Records are written by id, so running the migration again is harmless;
 *   attempts without ids get content-derived ids (see `legacyAttemptRecords`).
 * - Each run stamps the records it writes with one `updatedAt`, remembered in
 *   the `meta` record `{id: "migrated", at, stamps}`. A legacy session (an
 *   old-version tab may still write the key during a deploy) replaces the
 *   database copy only while that copy still carries a migration stamp, i.e.
 *   nobody edited it since. If both were edited, it is a conflict: the
 *   database copy stays and the legacy key is kept, never dropped. Deletions
 *   made in the new app win.
 * - A legacy key is removed only after every one of its records was written
 *   or found identical. A corrupt key (not a JSON array), an entry without an
 *   id, or a conflict keeps its key.
 * - Whoever signs in first on a browser receives that browser's legacy data
 *   (documented spec decision) and is recorded in {@link LEGACY_OWNER_KEY};
 *   legacy data written later (an old-version tab, or that account's
 *   localStorage-fallback writes) only ever migrates into the same account.
 * - Materias an account wrote in localStorage fallback mode
 *   (`studere.materias.v1`) follow the session rules once IndexedDB opens.
 *
 * If IndexedDB cannot open or read, the app keeps working on localStorage.
 * If the open only timed out and the database answers later in the same page
 * load, hydration runs again for the same account (once): the writes made on
 * the fallback meanwhile are in localStorage and migrate like legacy data.
 */

import { openUserDb, requestPersistence, type UserDb } from "@/lib/db";
import {
  beginHydration,
  cacheAdopt,
  clearPendingWrites,
  cacheGet,
  cacheTombstone,
  finishHydration,
  hydratedUserId,
  installCache,
  isHydrating,
  isNewer,
  now,
  readPendingWrites,
  storageMode,
  type Collection,
  type StorageMode,
  type StoredRecord,
} from "@/lib/storage-cache";
import {
  MATERIAS_KEY,
  MATERIAS_UPDATED_EVENT,
  readLegacyMateriaList,
  readLegacySessionList,
  SESSIONS_UPDATED_EVENT,
  STORAGE_KEY,
} from "@/lib/storage";
import {
  ANALYTICS_UPDATED_EVENT,
  LEGACY_ATTEMPT_KEYS,
  legacyAttemptRecords,
  readLegacyAttempts,
  type AttemptType,
} from "@/lib/analytics-storage";

export { isStorageReady } from "@/lib/storage-cache";

/** localStorage key naming the account that owns this browser's unscoped legacy keys. */
export const LEGACY_OWNER_KEY = "studere.legacy-owner";

type MigrationMeta = { id: "migrated"; at: string; stamps?: string[] };

function readOwner(): string | null {
  try {
    return window.localStorage.getItem(LEGACY_OWNER_KEY);
  } catch {
    return null;
  }
}

function writeOwner(userId: string) {
  try {
    window.localStorage.setItem(LEGACY_OWNER_KEY, userId);
  } catch {
    // Blocked storage: nothing can be migrated or written there either.
  }
}

function legacyKeys(): string[] {
  return [STORAGE_KEY, MATERIAS_KEY, ...Object.values(LEGACY_ATTEMPT_KEYS)];
}

function anyLegacyKey(): boolean {
  try {
    return legacyKeys().some((key) => window.localStorage.getItem(key) !== null);
  } catch {
    return false;
  }
}

/**
 * An account settling on localStorage writes the unscoped keys itself, so it
 * owns them: unless another account still has data waiting there.
 */
function claimForFallback(userId: string) {
  if (typeof window === "undefined") return;
  const owner = readOwner();
  if (owner === null || (owner !== userId && !anyLegacyKey())) writeOwner(userId);
}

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

/** Accounts whose late-opening database already triggered a second hydration. */
const lateRetried = new Set<string>();

/**
 * The database answered after the open timed out: if this account is still
 * the one signed in and settled on the fallback, load it from IndexedDB now.
 */
function retryAfterLateOpen(userId: string) {
  if (lateRetried.has(userId)) return;
  if (hydratedUserId() !== userId || isHydrating() || storageMode() !== "localstorage") return;
  lateRetried.add(userId);
  const promise = hydrate(userId);
  inflight = { userId, promise };
  promise.catch((error: unknown) => console.error("[Storage] Hydration after a late open failed", error));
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

  const db = await openUserDb(userId, { onLateOpen: () => retryAfterLateOpen(userId) });
  if (!db) {
    claimForFallback(userId);
    return settle("localstorage");
  }

  let rows: [StoredRecord[], StoredRecord[], StoredRecord[]];
  try {
    rows = await Promise.all([
      db.getAll<StoredRecord>("sessions"),
      db.getAll<StoredRecord>("materias"),
      db.getAll<StoredRecord>("attempts"),
    ]);
  } catch (error) {
    console.error("[Storage] Could not read IndexedDB, using localStorage", error);
    claimForFallback(userId);
    return settle("localstorage");
  }
  const loaded = await replayPending(db, userId, { sessions: rows[0], materias: rows[1], attempts: rows[2] });
  if (hydratedUserId() !== userId) return storageMode();

  installCache(db, loaded);
  try {
    await migrateLegacy(db, userId);
  } catch (error) {
    // Keys are only removed after their writes resolved, so nothing is lost.
    console.error("[Storage] Legacy migration stopped early", error);
  }
  const mode = settle("indexeddb");
  if (mode === "indexeddb") void requestPersistence(userId);
  return mode;
}

/**
 * Writes that failed on an earlier visit (see `queuePending` in
 * storage-cache) go into the database now, where newer than the stored copy.
 * The queue is cleared only once they are written; they show either way.
 */
async function replayPending(
  db: UserDb,
  userId: string,
  rows: Record<Collection, StoredRecord[]>,
): Promise<Record<Collection, StoredRecord[]>> {
  if (typeof window === "undefined") return rows;
  const pending = readPendingWrites(userId);
  const collections = Object.keys(pending) as Collection[];
  if (collections.length === 0) return rows;
  const merged = { ...rows };
  let allWritten = true;
  for (const collection of collections) {
    const byId = new Map(rows[collection].map((record) => [record.id, record]));
    const newer = (pending[collection] ?? []).filter((record) => {
      const stored = byId.get(record.id);
      return !stored || isNewer(record, stored);
    });
    if (newer.length === 0) continue;
    for (const record of newer) byId.set(record.id, record);
    merged[collection] = Array.from(byId.values());
    try {
      await db.putMany(collection, newer);
    } catch (error) {
      allWritten = false;
      console.error(`[Storage] Could not replay pending ${collection} writes; kept for the next load`, error);
    }
  }
  if (allWritten) clearPendingWrites(userId);
  return merged;
}

type Batch = { key: string; collection: Collection; records: StoredRecord[]; complete: boolean };

function hasId(value: unknown): value is StoredRecord {
  return !!value && typeof value === "object" && typeof (value as StoredRecord).id === "string";
}

/** Same record apart from `updatedAt`. */
function sameContent(a: StoredRecord, b: StoredRecord): boolean {
  const { updatedAt: _a, ...restA } = a;
  const { updatedAt: _b, ...restB } = b;
  return JSON.stringify(restA) === JSON.stringify(restB);
}

type Plan = { records: StoredRecord[]; conflicts: number };

/**
 * Which legacy sessions (or fallback-mode materias) to write, stamped with
 * `stamp`; see the rules at the top.
 */
function planRecords(collection: "sessions" | "materias", records: StoredRecord[], stamps: Set<string>, stamp: string): Plan {
  const plan: Plan = { records: [], conflicts: 0 };
  for (const record of records) {
    const live = cacheGet(collection, record.id);
    const existing = live ?? cacheTombstone(collection, record.id);
    let take: boolean;
    if (!existing) take = true;
    else if (record.updatedAt) take = isNewer(record, existing); // written by this version (fallback mode)
    else if (!live || sameContent(record, live)) take = false; // deleted here, or nothing new
    else if (live.updatedAt && stamps.has(live.updatedAt)) take = true; // unedited since migration
    else {
      take = false;
      plan.conflicts += 1;
    }
    if (take) plan.records.push(record.updatedAt ? record : { ...record, updatedAt: stamp });
  }
  return plan;
}

/** Attempt ids derive from their content: an id already here is the same attempt. */
function planAttempts(records: StoredRecord[], stamp: string): Plan {
  return {
    records: records
      .filter((record) => !cacheGet("attempts", record.id) && !cacheTombstone("attempts", record.id))
      .map((record) => ({ ...record, updatedAt: stamp })),
    conflicts: 0,
  };
}

function removeKey(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Blocked storage: the key stays and the next load migrates it again (idempotent).
  }
}

async function migrateLegacy(db: UserDb, userId: string): Promise<void> {
  if (typeof window === "undefined" || !anyLegacyKey()) return;
  const owner = readOwner();
  if (owner !== null && owner !== userId) {
    console.info("[Storage] Legacy data belongs to another account on this browser; leaving it in place");
    return;
  }
  if (owner === null) writeOwner(userId);

  const meta = (await db.getAll<StoredRecord>("meta")).find((record) => record.id === "migrated") as MigrationMeta | undefined;
  const stamps = new Set(meta?.stamps ?? []);
  const stamp = now();

  const batches: Batch[] = [];
  const present = (key: string) => {
    try {
      return window.localStorage.getItem(key) !== null;
    } catch {
      return false;
    }
  };

  // Sessions, and the materias an account wrote while on the localStorage
  // fallback: same rules, same owner check (above).
  const lists = [
    { key: STORAGE_KEY, collection: "sessions" as const, read: readLegacySessionList },
    { key: MATERIAS_KEY, collection: "materias" as const, read: readLegacyMateriaList },
  ];
  for (const { key, collection, read } of lists) {
    if (!present(key)) continue;
    const list = read();
    if (list === null) {
      console.warn(`[Storage] Legacy ${collection} list is corrupt; leaving it in place`);
      continue;
    }
    const valid = list.filter(hasId);
    const plan = planRecords(collection, valid, stamps, stamp);
    if (plan.conflicts > 0) {
      console.warn(`[Storage] ${plan.conflicts} legacy ${collection} record(s) conflict with newer edits; key kept`);
    }
    batches.push({
      key,
      collection,
      records: plan.records,
      complete: valid.length === list.length && plan.conflicts === 0,
    });
  }

  for (const type of Object.keys(LEGACY_ATTEMPT_KEYS) as AttemptType[]) {
    const key = LEGACY_ATTEMPT_KEYS[type];
    if (!present(key)) continue;
    const list = readLegacyAttempts(type);
    if (list === null) continue;
    batches.push({ key, collection: "attempts", records: planAttempts(legacyAttemptRecords(type, list), stamp).records, complete: true });
  }

  if (batches.length === 0) return;

  const results = await Promise.allSettled(
    batches.map((batch) => {
      // On screen for this visit whatever the write does; the key stays if it
      // fails. Not if another account signed in meanwhile: its cache is not ours.
      if (hydratedUserId() === userId) cacheAdopt(batch.collection, batch.records);
      if (batch.records.length === 0) return Promise.resolve();
      return Promise.resolve().then(() => db.putMany(batch.collection, batch.records));
    }),
  );

  // Remember this run's stamp first: until it is stored, its records count as
  // edited, which only ever keeps a key (the safe direction).
  const wroteStamped = results.some((result, index) => result.status === "fulfilled" && batches[index].records.length > 0);
  if (wroteStamped) {
    try {
      const next: MigrationMeta = { id: "migrated", at: meta?.at ?? stamp, stamps: [...stamps, stamp] };
      await db.put("meta", next);
    } catch (error) {
      console.error("[Storage] Could not record the migration stamp", error);
    }
  }

  results.forEach((result, index) => {
    const batch = batches[index];
    if (result.status === "fulfilled" && batch.complete) {
      removeKey(batch.key);
    } else if (result.status === "rejected") {
      console.error(`[Storage] Migration of ${batch.key} failed; key kept`, result.reason);
    }
  });
}
