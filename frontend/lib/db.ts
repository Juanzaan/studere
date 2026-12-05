/**
 * Minimal per-user IndexedDB key-value layer (raw IndexedDB, no wrapper).
 * Knows only store names; every store is keyed by `id`.
 */

export type StoreName = "sessions" | "materias" | "attempts" | "meta";

const STORE_NAMES: StoreName[] = ["sessions", "materias", "attempts", "meta"];
const DB_VERSION = 1;
/** After this long without an answer (e.g. an upgrade blocked by another tab), use the localStorage fallback. */
const OPEN_TIMEOUT_MS = 5000;

export interface UserDb {
  getAll<T>(store: StoreName): Promise<T[]>;
  put<T extends { id: string }>(store: StoreName, value: T): Promise<void>;
  putMany<T extends { id: string }>(store: StoreName, values: T[]): Promise<void>;
  delete(store: StoreName, id: string): Promise<void>;
  clear(store: StoreName): Promise<void>;
  /** Close the connection (an operation after this reopens it). */
  close(): void;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function run(
  db: IDBDatabase,
  store: StoreName,
  mode: IDBTransactionMode,
  work: (objectStore: IDBObjectStore) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(store, mode);
      work(tx.objectStore(store));
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function getAllFrom<T>(db: IDBDatabase, store: StoreName): Promise<T[]> {
  return new Promise<T[]>((resolve, reject) => {
    try {
      const request = db.transaction(store, "readonly").objectStore(store).getAll();
      requestToPromise(request).then((rows) => resolve(rows as T[]), reject);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Errors after which the connection is presumed dead (iOS Safari: "Connection
 * to Indexed Database server lost" after backgrounding; a closed connection).
 */
const RETRYABLE_ERRORS = new Set(["InvalidStateError", "UnknownError"]);

function isRetryable(error: unknown): boolean {
  return !!error && typeof error === "object" && RETRYABLE_ERRORS.has((error as { name?: unknown }).name as string);
}

export type OpenOptions = {
  /**
   * Called when the open gave up after the timeout but the database answered
   * later in the same page load (that late connection is closed): opening it
   * again should now be quick.
   */
  onLateOpen?: () => void;
};

/** Opens `name` (at `version`, or whatever version it has now), with the 5 s timeout. Null on failure. */
async function openRaw(name: string, version?: number, options: OpenOptions = {}): Promise<IDBDatabase | null> {
  try {
    const request = version === undefined ? indexedDB.open(name) : indexedDB.open(name, version);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORE_NAMES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: "id" });
        }
      }
    };
    let timedOut = false;
    const opened = requestToPromise(request).then((db) => {
      // Opened after we gave up: release it so it does not block other tabs.
      if (timedOut) {
        db.close();
        try {
          options.onLateOpen?.();
        } catch (error) {
          console.error("[Storage] Late-open handler failed", error);
        }
      }
      return db;
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve(null);
      }, OPEN_TIMEOUT_MS);
    });
    return await Promise.race([opened, timeout]).finally(() => clearTimeout(timer));
  } catch {
    return null;
  }
}

/**
 * A UserDb over a connection that heals: when the connection closes (the
 * browser dropped it, or another tab upgraded the database) or an operation
 * fails with a connection error, the next attempt reopens it, and a failed
 * operation is retried once on the new connection.
 */
function connection(name: string, initial: IDBDatabase): UserDb {
  let current: IDBDatabase | null = null;
  let reopening: Promise<IDBDatabase> | null = null;

  const adopt = (db: IDBDatabase) => {
    db.onversionchange = () => {
      db.close();
      if (current === db) current = null;
    };
    db.onclose = () => {
      if (current === db) current = null;
    };
    current = db;
  };
  adopt(initial);

  const get = (): Promise<IDBDatabase> => {
    if (current) return Promise.resolve(current);
    reopening ??= openRaw(name)
      .then((db) => {
        if (!db) throw new DOMException("Could not reopen the database", "UnknownError");
        adopt(db);
        return db;
      })
      .finally(() => {
        reopening = null;
      });
    return reopening;
  };

  const withRetry = async <T>(op: (db: IDBDatabase) => Promise<T>): Promise<T> => {
    const db = await get();
    try {
      return await op(db);
    } catch (error) {
      if (!isRetryable(error) && current === db) throw error;
      if (current === db) {
        current = null;
        try {
          db.close();
        } catch {
          // Already closed.
        }
      }
      return op(await get());
    }
  };

  return {
    getAll<T>(store: StoreName) {
      return withRetry((db) => getAllFrom<T>(db, store));
    },
    put(store, value) {
      return withRetry((db) => run(db, store, "readwrite", (s) => void s.put(value)));
    },
    putMany(store, values) {
      return withRetry((db) =>
        run(db, store, "readwrite", (s) => {
          for (const value of values) s.put(value);
        }),
      );
    },
    delete(store, id) {
      return withRetry((db) => run(db, store, "readwrite", (s) => void s.delete(id)));
    },
    clear(store) {
      return withRetry((db) => run(db, store, "readwrite", (s) => void s.clear()));
    },
    close() {
      const db = current;
      current = null;
      try {
        db?.close();
      } catch {
        // Already closed.
      }
    },
  };
}

/**
 * Opens `studere-${userId}`; resolves null when IndexedDB is unavailable or
 * fails to open (or does not answer within 5 s; see {@link OpenOptions}).
 */
export async function openUserDb(userId: string, options?: OpenOptions): Promise<UserDb | null> {
  if (typeof indexedDB === "undefined" || !indexedDB) return null;
  const name = `studere-${userId}`;
  const db = await openRaw(name, DB_VERSION, options);
  return db ? connection(name, db) : null;
}

/** localStorage key remembering that the account was already asked for persistent storage. */
export function persistAskedKey(userId: string): string {
  return `studere.persist-asked.${userId}`;
}

/**
 * Asks the browser not to evict this origin's storage. Resolves false if
 * unsupported or denied. Skipped when the storage is already persistent;
 * with a `userId`, asked at most once per account on this browser (Firefox
 * shows a prompt for every call).
 */
export async function requestPersistence(userId?: string): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return true;
    if (userId !== undefined) {
      if (window.localStorage.getItem(persistAskedKey(userId)) !== null) return false;
      window.localStorage.setItem(persistAskedKey(userId), new Date().toISOString());
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
