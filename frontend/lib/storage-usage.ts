/**
 * How much of this browser's storage the app is using.
 *
 * Classes live in localStorage, which browsers cap per site at about five
 * million characters. A semester of classes can get there, so the library
 * shows a meter and the app warns before saving starts to fail.
 */
import { canUseStorage } from "@/lib/local-storage-guard";

/** What browsers keep per site in localStorage (Chrome, Firefox, Safari: ~5M characters). */
export const STORAGE_BUDGET_CHARS = 5_000_000;
/** From here on the app warns once per visit. */
export const STORAGE_WARN_RATIO = 0.8;

export type StorageUsage = { usedChars: number; budgetChars: number; ratio: number };

/** Characters stored by this site (keys and values), against the browser's cap. */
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

/** "1,2 MB" style size of a count of characters (one byte each as UTF-8, roughly). */
export function formatStorageSize(chars: number): string {
  const mb = chars / 1_000_000;
  if (mb < 0.1) return `${Math.max(1, Math.round(chars / 1000))} KB`;
  return `${mb.toLocaleString("es-UY", { maximumFractionDigits: 1 })} MB`;
}
