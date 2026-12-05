/**
 * In-memory cache over the signed-in user's IndexedDB (see `lib/db.ts`).
 *
 * After {@link hydrateStorage} loads a user's records, reads are synchronous
 * (straight from this cache) and every write updates the cache first and then
 * goes to the database in the background ("write-through"). Before hydration,
 * or when IndexedDB cannot open, `mode` stays "localstorage" and the storage
 * modules keep using localStorage exactly as before.
 *
 * Deletions keep a tombstone `{id, deletedAt, updatedAt}` in the database so a
 * backup import can tell "deleted here later" from "never had it"; tombstones
 * are never shown.
 */

import type { StoreName, UserDb } from "@/lib/db";
import { STORAGE_FULL_EVENT } from "@/lib/local-storage-guard";

export type StorageMode = "localstorage" | "indexeddb";
export type Collection = Extract<StoreName, "sessions" | "materias" | "attempts">;
export type Tombstone = { id: string; deletedAt: string; updatedAt: string };
export type StoredRecord = { id: string; updatedAt?: string; deletedAt?: string };

/** Dispatched on `window` whenever sessions change (re-exported by `lib/storage.ts`). */
export const SESSIONS_UPDATED_EVENT = "studere:sessions-updated";
/** Dispatched on `window` whenever materias change (re-exported by `lib/storage.ts`). */
export const MATERIAS_UPDATED_EVENT = "studere:materias-updated";
/** Dispatched on `window` on attempt writes (re-exported by `lib/analytics-storage.ts`). */
export const ANALYTICS_UPDATED_EVENT = "studere:analytics-updated";

const COLLECTION_EVENTS: Record<"sessions" | "materias" | "attempts", string> = {
  sessions: SESSIONS_UPDATED_EVENT,
  materias: MATERIAS_UPDATED_EVENT,
  attempts: ANALYTICS_UPDATED_EVENT,
};

/**
 * Dispatched on `window` when a background write to IndexedDB fails (after
 * the database layer's reopen-and-retry). A `CustomEvent` whose
 * `detail.queued` says whether the records were kept in the pending queue.
 */
export const STORAGE_WRITE_FAILED_EVENT = "studere:storage-write-failed";
export type StorageWriteFailedDetail = { queued: boolean };

/** localStorage key of an account's writes that never reached IndexedDB. */
export function pendingWritesKey(userId: string): string {
  return `studere.pending-writes.${userId}`;
}

export type PendingWrites = Partial<Record<Collection, StoredRecord[]>>;

const COLLECTIONS: Collection[] = ["sessions", "materias", "attempts"];

type State = {
  mode: StorageMode;
  /** True once hydration finished (in either mode). */
  ready: boolean;
  /** True while a hydration is running: reads return nothing until it ends. */
  pending: boolean;
  /** True after a sign-out until the next hydration: reads return nothing, writes are refused. */
  signedOut: boolean;
  userId: string | null;
  db: UserDb | null;
  live: Record<Collection, Map<string, StoredRecord>>;
  dead: Record<Collection, Map<string, Tombstone>>;
  version: number;
  writes: Set<Promise<void>>;
  /** Tells this account's other tabs about each write, and hears theirs. */
  channel: BroadcastChannel | null;
};

type TabMessage = { userId: string; collection: Collection; records: StoredRecord[] };

function emptyMaps<T>(): Record<Collection, Map<string, T>> {
  return { sessions: new Map(), materias: new Map(), attempts: new Map() };
}

const state: State = {
  mode: "localstorage",
  ready: false,
  pending: false,
  signedOut: false,
  userId: null,
  db: null,
  live: emptyMaps(),
  dead: emptyMaps(),
  version: 0,
  writes: new Set(),
  channel: null,
};

export function storageMode(): StorageMode {
  return state.mode;
}

/** True when reads and writes go to the in-memory cache over IndexedDB. */
export function usingIndexedDb(): boolean {
  return state.mode === "indexeddb" && state.db !== null;
}

/**
 * True while no account's data may be read or written: a hydration is
 * loading the user's data, or the account signed out and the next one has
 * not started loading. Reads return nothing and writes are refused.
 */
export function isHydrating(): boolean {
  return state.pending || state.signedOut;
}

/** True once {@link hydrateStorage} has finished for the current user. */
export function isStorageReady(): boolean {
  return state.ready;
}

export function hydratedUserId(): string | null {
  return state.userId;
}

/** Bumps on every cache change; readers memoize derived views on it. */
export function cacheVersion(): number {
  return state.version;
}

let lastStamp = 0;

/**
 * The current time as ISO, strictly later than the previous call's: an edit
 * made in the same millisecond as the migration stamp must not pass for
 * "unedited since migration".
 */
export function now(): string {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return new Date(lastStamp).toISOString();
}

/** Strict "a was written after b" on `updatedAt` (missing counts as oldest). */
export function isNewer(a: { updatedAt?: string } | undefined, b: { updatedAt?: string } | undefined): boolean {
  return (a?.updatedAt ?? "") > (b?.updatedAt ?? "");
}

export function isTombstone(record: StoredRecord): record is Tombstone {
  return typeof record.deletedAt === "string";
}

/** Live records of a collection (no tombstones), in insertion order. */
export function cacheValues<T extends StoredRecord>(collection: Collection): T[] {
  return Array.from(state.live[collection].values()) as T[];
}

export function cacheGet<T extends StoredRecord>(collection: Collection, id: string): T | undefined {
  return state.live[collection].get(id) as T | undefined;
}

export function cacheTombstone(collection: Collection, id: string): Tombstone | undefined {
  return state.dead[collection].get(id);
}

export function cacheTombstones(collection: Collection): Tombstone[] {
  return Array.from(state.dead[collection].values());
}

/** The account's queued writes (empty when none or unreadable). */
export function readPendingWrites(userId: string): PendingWrites {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(pendingWritesKey(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return {};
    const pending: PendingWrites = {};
    for (const collection of COLLECTIONS) {
      const list = (parsed as Record<string, unknown>)[collection];
      if (Array.isArray(list)) {
        pending[collection] = list.filter(
          (record): record is StoredRecord => !!record && typeof record === "object" && typeof record.id === "string",
        );
      }
    }
    return pending;
  } catch {
    return {};
  }
}

export function clearPendingWrites(userId: string): void {
  try {
    window.localStorage.removeItem(pendingWritesKey(userId));
  } catch {
    // Blocked storage: the next load replays it again (harmless, newest wins).
  }
}

/**
 * Keep records whose database write failed in localStorage, so the next
 * hydration can replay them. Returns false if even that failed.
 */
function queuePending(userId: string, collection: Collection, records: StoredRecord[]): boolean {
  try {
    const pending = readPendingWrites(userId);
    const byId = new Map((pending[collection] ?? []).map((record) => [record.id, record]));
    for (const record of records) {
      const queued = byId.get(record.id);
      if (!queued || !isNewer(queued, record)) byId.set(record.id, record);
    }
    pending[collection] = Array.from(byId.values());
    window.localStorage.setItem(pendingWritesKey(userId), JSON.stringify(pending));
    return true;
  } catch (error) {
    console.error("[Storage] Could not queue the failed write", error);
    return false;
  }
}

function reportFailure(error: unknown, queued: boolean) {
  console.error("[Storage] IndexedDB write failed", error);
  if (typeof window === "undefined") return;
  const quota = error instanceof DOMException && error.name === "QuotaExceededError";
  if (quota) {
    window.dispatchEvent(new Event(STORAGE_FULL_EVENT));
    return;
  }
  window.dispatchEvent(
    new CustomEvent<StorageWriteFailedDetail>(STORAGE_WRITE_FAILED_EVENT, { detail: { queued } }),
  );
}

function track(write: Promise<void>): Promise<void> {
  state.writes.add(write);
  void write.finally(() => state.writes.delete(write));
  return write;
}

/** Resolves once every write started so far has settled (tests, export). */
export async function flushStorageWrites(): Promise<void> {
  while (state.writes.size > 0) {
    await Promise.all(Array.from(state.writes));
  }
}

function closeChannel() {
  state.channel?.close();
  state.channel = null;
}

/**
 * Another tab of the same account wrote records: take the ones newer than
 * ours, so this tab's next write does not put back a stale copy.
 */
function onTabMessage(event: MessageEvent<TabMessage>) {
  const { userId, collection, records } = event.data ?? ({} as TabMessage);
  if (!usingIndexedDb() || userId !== state.userId || !COLLECTION_EVENTS[collection] || !Array.isArray(records)) return;
  const newer = records.filter((record) => {
    if (!record || typeof record.id !== "string") return false;
    const ours = state.live[collection].get(record.id) ?? state.dead[collection].get(record.id);
    return !ours || isNewer(record, ours);
  });
  if (newer.length === 0) return;
  cacheAdopt(collection, newer);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(COLLECTION_EVENTS[collection]));
}

function openChannel(userId: string) {
  closeChannel();
  if (typeof BroadcastChannel === "undefined") return;
  try {
    state.channel = new BroadcastChannel(`studere-storage-${userId}`);
    state.channel.onmessage = onTabMessage;
  } catch {
    state.channel = null;
  }
}

function persist(collection: Collection, records: StoredRecord[]) {
  const db = state.db;
  if (!db || records.length === 0) return;
  if (state.channel && state.userId) {
    try {
      state.channel.postMessage({ userId: state.userId, collection, records } satisfies TabMessage);
    } catch {
      // Other tabs pick the change up on their next load.
    }
  }
  const userId = state.userId;
  // putMany can throw synchronously in odd browsers; keep it inside the promise.
  // The database layer already reopened and retried once: what still fails
  // waits in the pending queue for the next load.
  track(
    Promise.resolve()
      .then(() => db.putMany(collection, records))
      .catch((error: unknown) => {
        const queued = userId !== null && typeof window !== "undefined" && queuePending(userId, collection, records);
        reportFailure(error, queued);
      }),
  );
}

/**
 * Store records as given (callers stamp `updatedAt`). A record with
 * `deletedAt` becomes a tombstone; any other record replaces a tombstone.
 */
export function cachePut(collection: Collection, records: StoredRecord[]): void {
  cacheAdopt(collection, records);
  persist(collection, records);
}

/**
 * Put records into the cache WITHOUT writing them to the database (the
 * caller writes and awaits them itself, as the migration does).
 */
export function cacheAdopt(collection: Collection, records: StoredRecord[]): void {
  for (const record of records) {
    if (isTombstone(record)) {
      state.live[collection].delete(record.id);
      state.dead[collection].set(record.id, record);
    } else {
      state.dead[collection].delete(record.id);
      // Re-inserting keeps the map's order meaningful for "newest last".
      state.live[collection].delete(record.id);
      state.live[collection].set(record.id, record);
    }
  }
  state.version += 1;
}

/** Delete live records, leaving tombstones. Returns the removed records. */
export function cacheDelete<T extends StoredRecord>(collection: Collection, ids: string[]): T[] {
  const at = now();
  const removed: T[] = [];
  const tombstones: Tombstone[] = [];
  for (const id of ids) {
    const record = state.live[collection].get(id);
    if (!record) continue;
    removed.push(record as T);
    tombstones.push({ id, deletedAt: at, updatedAt: at });
  }
  if (tombstones.length > 0) cachePut(collection, tombstones);
  return removed;
}

/** Tell every subscriber (sidebar, hooks) to re-read: the cache was swapped. */
function emitAllCollections() {
  if (typeof window === "undefined") return;
  for (const event of Object.values(COLLECTION_EVENTS)) window.dispatchEvent(new Event(event));
}

/** Called by hydration: begin loading for `userId`, reads return nothing until done. */
export function beginHydration(userId: string): void {
  closeChannel();
  state.pending = true;
  state.signedOut = false;
  state.ready = false;
  state.userId = userId;
  state.db = null;
  state.live = emptyMaps();
  state.dead = emptyMaps();
  state.version += 1;
  // Whatever is on screen belongs to the previous account (or none).
  emitAllCollections();
}

/**
 * Forget the signed-in account's cache (sign-out), and subscribers re-read.
 * Until the next {@link beginHydration} reads return nothing and writes are
 * refused: falling back to the unscoped localStorage keys could show (or
 * write into) another account's data. Writes already started still finish
 * against the previous account's database.
 */
export function resetStorage(): void {
  closeChannel();
  state.mode = "localstorage";
  state.ready = false;
  state.pending = false;
  state.signedOut = true;
  state.userId = null;
  state.db = null;
  state.live = emptyMaps();
  state.dead = emptyMaps();
  state.version += 1;
  emitAllCollections();
}

/** Called by hydration with the user's records (tombstones included). */
export function installCache(db: UserDb, records: Record<Collection, StoredRecord[]>): void {
  state.db = db;
  state.mode = "indexeddb";
  if (state.userId) openChannel(state.userId);
  state.live = emptyMaps();
  state.dead = emptyMaps();
  for (const collection of COLLECTIONS) {
    for (const record of records[collection]) {
      if (isTombstone(record)) state.dead[collection].set(record.id, record);
      else state.live[collection].set(record.id, record);
    }
  }
  state.version += 1;
}

/** Called by hydration when it ends, in whichever mode it settled on. */
export function finishHydration(mode: StorageMode): void {
  if (mode === "localstorage") {
    closeChannel();
    state.db = null;
    state.live = emptyMaps();
    state.dead = emptyMaps();
  }
  state.mode = mode;
  state.pending = false;
  state.ready = true;
  state.version += 1;
}

/** Back to the pre-hydration state (localStorage mode, empty cache). Tests only. */
export function resetStorageForTests(): void {
  closeChannel();
  state.mode = "localstorage";
  state.ready = false;
  state.pending = false;
  state.signedOut = false;
  state.userId = null;
  state.db = null;
  state.live = emptyMaps();
  state.dead = emptyMaps();
  state.version += 1;
  state.writes.clear();
}
