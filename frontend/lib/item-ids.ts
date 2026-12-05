/**
 * Stable ids for study items (concepts, flashcards, quiz questions).
 *
 * The id is derived from the item's own text, so the same question gets the
 * same id in every session and survives re-reads. Per-item attempts key on it.
 */

import { normalizeKey } from "@/lib/session-normalizer";

export type ItemKind = "concept" | "card" | "quiz";

const PREFIX: Record<ItemKind, string> = { concept: "c_", card: "f_", quiz: "q_" };

/** 32-bit FNV-1a hash as 8 lowercase hex chars. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Stable id for an item: kind prefix + hash of its normalized text. */
export function itemId(kind: ItemKind, text: string): string {
  // normalizeKey drops everything outside [a-z0-9], so text in other scripts
  // (Cyrillic, CJK, Arabic...) or symbols only would all hash alike; fall back
  // to the raw text, lowercased with whitespace collapsed.
  const key = normalizeKey(text) || text.toLowerCase().replace(/\s+/g, " ").trim();
  return PREFIX[kind] + fnv1a(key);
}
