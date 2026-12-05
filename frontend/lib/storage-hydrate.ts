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
 * load, the account moves to IndexedDB (once, see {@link hydrateLate}): the
 * fallback keeps serving reads and writes until one synchronous swap, and
 * what it saved migrates like legacy data.
 * - A legacy key is removed only if its text is still what the migration
 *   read: a tab that wrote it meanwhile keeps it for the next load.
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
  const promise = hydrateLate(userId);
  inflight = { userId, promise };
  promise.catch((error: unknown) => console.error("[Storage] Hydration after a late open failed", error));
}

/**
 * Move an account that settled on the fallback to IndexedDB without a gap:
 * the database is opened and read while the fallback stays live (reads and
 * writes keep working), then in one synchronous step the cache is installed,
 * the legacy keys (the fallback's own saves included) are read and adopted
 * and the mode flips; their database writes follow in the background.
 */
async function hydrateLate(userId: string): Promise<StorageMode> {
  const stillOnFallback = () => hydratedUserId() === userId && !isHydrating() && storageMode() === "localstorage";
  const db = await openUserDb(userId);
  if (!db) return storageMode();
  const abandon = () => {
    db.close();
    return storageMode();
  };
  if (!stillOnFallback()) return abandon();

  let loaded: Record<Collection, StoredRecord[]>;
  let meta: MigrationMeta | undefined;
  try {
    const rows = await Promise.all([
      db.getAll<StoredRecord>("sessions"),
      db.getAll<StoredRecord>("materias"),
      db.getAll<StoredRecord>("attempts"),
    ]);
    loaded = await replayPending(db, userId, { sessions: rows[0], materias: rows[1], attempts: rows[2] });
    meta = await readMigrationMeta(db);
  } catch (error) {
    console.error("[Storage] Could not read IndexedDB after a late open; staying on localStorage", error);
    return abandon();
  }

  // The swap: nothing below awaits until the mode has flipped.
  if (!stillOnFallback()) return abandon();
  installCache(db, loaded);
  const plan = typeof window === "undefined" ? null : planMigration(userId, meta);
  if (plan) adoptMigration(plan);
  finishHydration("indexeddb");
  emitAll();
  void requestPersistence(userId);

  if (plan) {
    try {
      await writeMigration(db, plan, userId);
    } catch (error) {
      console.error("[Storage] Legacy migration stopped early", error);
    }
  }
  return "indexeddb";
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
    db.close();
    claimForFallback(userId);
    return settle("localstorage");
  }
  const loaded = await replayPending(db, userId, { sessions: rows[0], materias: rows[1], attempts: rows[2] });
  if (hydratedUserId() !== userId) {
    // Another account took over meanwhile: this connection is not needed.
    db.close();
    return storageMode();
  }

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

type Batch = { key: string; raw: string | null; collection: Collection; records: StoredRecord[]; complete: boolean };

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

/** Remove `key` only if it still holds `raw` (what the migration read). */
function removeKeyIfUnchanged(key: string, raw: string | null) {
  try {
    if (window.localStorage.getItem(key) !== raw) {
      console.warn(`[Storage] ${key} changed while it was migrating; kept for the next load`);
      return;
    }
    window.localStorage.removeItem(key);
  } catch {
    // Blocked storage: the key stays and the next load migrates it again (idempotent).
  }
}

function rawKey(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Whether `userId` may receive this browser's legacy data; the first account
 * to ask becomes the owner.
 */
function claimLegacy(userId: string): boolean {
  const owner = readOwner();
  if (owner !== null && owner !== userId) {
    console.info("[Storage] Legacy data belongs to another account on this browser; leaving it in place");
    return false;
  }
  if (owner === null) writeOwner(userId);
  return true;
}

async function readMigrationMeta(db: UserDb): Promise<MigrationMeta | undefined> {
  return (await db.getAll<StoredRecord>("meta")).find((record) => record.id === "migrated") as MigrationMeta | undefined;
}

type MigrationPlan = { meta?: MigrationMeta; stamps: Set<string>; stamp: string; batches: Batch[] };

/**
 * Read the legacy keys and decide what to write (synchronous: the cache must
 * be this account's, installed). Null when there is nothing to migrate or the
 * data belongs to another account.
 */
function planMigration(userId: string, meta: MigrationMeta | undefined): MigrationPlan | null {
  if (!anyLegacyKey() || !claimLegacy(userId)) return null;
  const stamps = new Set(meta?.stamps ?? []);
  const stamp = now();
  const batches: Batch[] = [];

  // Sessions, and the materias an account wrote while on the localStorage
  // fallback: same rules, same owner check (above).
  const lists = [
    { key: STORAGE_KEY, collection: "sessions" as const, read: readLegacySessionList },
    { key: MATERIAS_KEY, collection: "materias" as const, read: readLegacyMateriaList },
  ];
  for (const { key, collection, read } of lists) {
    const raw = rawKey(key);
    if (raw === null) continue;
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
      raw,
      collection,
      records: plan.records,
      complete: valid.length === list.length && plan.conflicts === 0,
    });
  }

  for (const type of Object.keys(LEGACY_ATTEMPT_KEYS) as AttemptType[]) {
    const key = LEGACY_ATTEMPT_KEYS[type];
    const raw = rawKey(key);
    if (raw === null) continue;
    const list = readLegacyAttempts(type);
    if (list === null) continue;
    batches.push({ key, raw, collection: "attempts", records: planAttempts(legacyAttemptRecords(type, list), stamp).records, complete: true });
  }

  return batches.length === 0 ? null : { meta, stamps, stamp, batches };
}

/** On screen for this visit whatever the database writes do; a key stays if its write fails. */
function adoptMigration(plan: MigrationPlan) {
  for (const batch of plan.batches) cacheAdopt(batch.collection, batch.records);
}

/**
 * The cached copies of `records` that are newer than them: the student edited
 * them after the migration planned (possible after a late-open swap, where
 * saving goes on while the migration writes).
 */
function newerInCache(userId: string, collection: Collection, records: StoredRecord[]): Map<string, StoredRecord> {
  const newer = new Map<string, StoredRecord>();
  if (hydratedUserId() !== userId || storageMode() !== "indexeddb") return newer;
  for (const record of records) {
    const cached = cacheGet(collection, record.id) ?? cacheTombstone(collection, record.id);
    if (cached && isNewer(cached, record)) newer.set(record.id, cached);
  }
  return newer;
}

/**
 * Write the planned records, record the stamp, then remove the keys that are
 * done and unchanged. A record the student edited meanwhile is written as its
 * cached (newer) copy, and once the batch is written any copy edited during
 * the write is written again, so an older migration copy never ends up last.
 */
async function writeMigration(db: UserDb, plan: MigrationPlan, userId: string): Promise<void> {
  const { batches, meta, stamps, stamp } = plan;
  const results = await Promise.allSettled(
    batches.map((batch) =>
      batch.records.length === 0
        ? Promise.resolve()
        : Promise.resolve().then(async () => {
            const newer = newerInCache(userId, batch.collection, batch.records);
            const written = batch.records.map((record) => newer.get(record.id) ?? record);
            await db.putMany(batch.collection, written);
            const edited = Array.from(newerInCache(userId, batch.collection, written).values());
            if (edited.length > 0) await db.putMany(batch.collection, edited);
          }),
    ),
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
      removeKeyIfUnchanged(batch.key, batch.raw);
    } else if (result.status === "rejected") {
      console.error(`[Storage] Migration of ${batch.key} failed; key kept`, result.reason);
    }
  });
}

async function migrateLegacy(db: UserDb, userId: string): Promise<void> {
  if (typeof window === "undefined" || !anyLegacyKey()) return;
  // Claim before the meta read, so a second account signing in meanwhile
  // sees this one as the owner.
  if (!claimLegacy(userId)) return;
  const meta = await readMigrationMeta(db);
  // Another account signed in meanwhile: its cache is not ours to plan against.
  if (hydratedUserId() !== userId) return;
  const plan = planMigration(userId, meta);
  if (!plan) return;
  adoptMigration(plan);
  await writeMigration(db, plan, userId);
}
