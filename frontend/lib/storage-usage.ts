/**
 * How much of this browser's storage the app is using.
 *
 * Once the account's classes live in IndexedDB the browser reports usage and
 * quota itself (`navigator.storage.estimate()`, in bytes). In localStorage
 * fallback mode browsers cap a site at about five million characters, so the
 * app counts what it stored against that. Either way the library shows a
 * meter and the app warns before saving starts to fail.
 */
import { canUseStorage } from "@/lib/local-storage-guard";
import { usingIndexedDb } from "@/lib/storage-cache";

/** What browsers keep per site in localStorage (Chrome, Firefox, Safari: ~5M characters). */
export const STORAGE_BUDGET_CHARS = 5_000_000;
/** From here on the app warns once per visit. */
export const STORAGE_WARN_RATIO = 0.8;

/** `usedChars`/`budgetChars`: characters in localStorage mode, bytes in IndexedDB mode. */
export type StorageUsage = { usedChars: number; budgetChars: number; ratio: number };

/** Characters stored by this site in localStorage (keys and values), against the browser's cap. */
export function storageUsage(): StorageUsage {
  let used = 0;
  if (canUseStorage()) {
    try {
      const store = window.localStorage;
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key === null) continue;
        used += key.length + (store.getItem(key)?.length ?? 0);
      }
    } catch {
      // Blocked storage: nothing measurable, nothing to warn about.
    }
  }
  return { usedChars: used, budgetChars: STORAGE_BUDGET_CHARS, ratio: Math.min(1, used / STORAGE_BUDGET_CHARS) };
}

/**
 * Usage where the classes actually live: the browser's estimate when they are
 * in IndexedDB, else the localStorage count of {@link storageUsage}.
 */
export async function measureStorageUsage(): Promise<StorageUsage> {
  if (usingIndexedDb() && typeof navigator !== "undefined" && navigator.storage?.estimate) {
    try {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      if (quota > 0) return { usedChars: usage, budgetChars: quota, ratio: Math.min(1, usage / quota) };
    } catch {
      // No estimate: fall back to what localStorage holds.
    }
  }
  return storageUsage();
}

/** "1,2 MB" style size of a count of characters or bytes (one byte per character as UTF-8, roughly). */
export function formatStorageSize(chars: number): string {
  const mb = chars / 1_000_000;
  if (mb < 0.1) return `${Math.max(1, Math.round(chars / 1000))} KB`;
  if (mb >= 1000) return `${(mb / 1000).toLocaleString("es-UY", { maximumFractionDigits: 1 })} GB`;
  return `${mb.toLocaleString("es-UY", { maximumFractionDigits: 1 })} MB`;
}
