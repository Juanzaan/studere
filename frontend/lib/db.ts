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

function wrap(db: IDBDatabase): UserDb {
  return {
    getAll<T>(store: StoreName) {
      return new Promise<T[]>((resolve, reject) => {
        try {
          const request = db.transaction(store, "readonly").objectStore(store).getAll();
          requestToPromise(request).then((rows) => resolve(rows as T[]), reject);
        } catch (error) {
          reject(error);
        }
      });
    },
    put(store, value) {
      return run(db, store, "readwrite", (s) => void s.put(value));
    },
    putMany(store, values) {
      return run(db, store, "readwrite", (s) => {
        for (const value of values) s.put(value);
      });
    },
    delete(store, id) {
      return run(db, store, "readwrite", (s) => void s.delete(id));
    },
    clear(store) {
      return run(db, store, "readwrite", (s) => void s.clear());
    },
  };
}

/** Opens `studere-${userId}`; resolves null when IndexedDB is unavailable or fails to open. */
export async function openUserDb(userId: string): Promise<UserDb | null> {
  if (typeof indexedDB === "undefined" || !indexedDB) return null;
  try {
    const request = indexedDB.open(`studere-${userId}`, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORE_NAMES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: "id" });
        }
      }
    };
    let timedOut = false;
    const opened = requestToPromise(request).then((db) => {
      // Opened after we gave up: release it so it does not block other tabs.
      if (timedOut) db.close();
      return db;
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve(null);
      }, OPEN_TIMEOUT_MS);
    });
    const db = await Promise.race([opened, timeout]).finally(() => clearTimeout(timer));
    if (!db) return null;
    db.onversionchange = () => db.close();
    return wrap(db);
  } catch {
    return null;
  }
}

/** Asks the browser not to evict this origin's storage. Resolves false if unsupported or denied. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
