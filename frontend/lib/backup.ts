/**
 * Backup copy of everything this account keeps in the browser: one JSON file
 * the user downloads ("Exportar copia") and can load back on any device
 * ("Importar copia").
 *
 * Import merges by id and never loses newer work: a record is taken only when
 * it is new here or its `updatedAt` is newer than ours; deletions travel as
 * tombstones (`deletedAt`) and win over older copies.
 */

import {
  cacheGet,
  cacheTombstone,
  cacheTombstones,
  flushStorageWrites,
  isNewer,
  usingIndexedDb,
  type Collection,
  type StoredRecord,
} from "@/lib/storage-cache";
import { getCachedMaterias, getRawStoredSessions, putMateriasVerbatim, putSessionsVerbatim } from "@/lib/storage";
import { getAttemptRecords, mergeAttemptRecords, type AttemptRecord } from "@/lib/analytics-storage";

export const BACKUP_VERSION = 1;

export type Backup = {
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  sessions: StoredRecord[];
  materias: StoredRecord[];
  attempts: AttemptRecord[];
};

export type ImportResult = { added: number; updated: number; skipped: number };

function withTombstones(collection: Collection, live: StoredRecord[]): StoredRecord[] {
  return usingIndexedDb() ? [...live, ...cacheTombstones(collection)] : live;
}

/** Everything stored for this account, as a JSON file. */
export async function exportBackup(): Promise<Blob> {
  await flushStorageWrites();
  const backup: Backup = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    sessions: withTombstones("sessions", getRawStoredSessions() as StoredRecord[]),
    materias: withTombstones("materias", getCachedMaterias()),
    attempts: getAttemptRecords(),
  };
  return new Blob([JSON.stringify(backup)], { type: "application/json" });
}

/** "studere-copia-2026-12-05.json" */
export function backupFileName(date = new Date()): string {
  return `studere-copia-${date.toISOString().slice(0, 10)}.json`;
}

function hasId(value: unknown): value is StoredRecord {
  return !!value && typeof value === "object" && typeof (value as StoredRecord).id === "string";
}

function isAttemptRecord(value: unknown): value is AttemptRecord {
  if (!hasId(value)) return false;
  const record = value as AttemptRecord;
  return (
    (record.type === "quiz" || record.type === "flashcard" || record.type === "item") &&
    typeof record.seq === "number" &&
    !!record.attempt &&
    typeof record.attempt === "object"
  );
}

function parse(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("El archivo no es una copia de Studere.");
  }
  const backup = data as Partial<Backup> | null;
  if (
    !backup ||
    typeof backup !== "object" ||
    backup.version !== BACKUP_VERSION ||
    !Array.isArray(backup.sessions) ||
    !Array.isArray(backup.attempts)
  ) {
    throw new Error("El archivo no es una copia de Studere.");
  }
  return {
    version: BACKUP_VERSION,
    exportedAt: String(backup.exportedAt ?? ""),
    sessions: backup.sessions.filter(hasId),
    materias: Array.isArray(backup.materias) ? backup.materias.filter(hasId) : [],
    attempts: backup.attempts.filter(isAttemptRecord),
  };
}

/** What we hold for an id: the live record or its tombstone. */
function existing(collection: Collection, id: string, local: Map<string, StoredRecord>): StoredRecord | undefined {
  if (usingIndexedDb()) return cacheGet(collection, id) ?? cacheTombstone(collection, id);
  return local.get(id);
}

function merge(collection: Collection, incoming: StoredRecord[], localList: StoredRecord[]) {
  const local = new Map(localList.map((record) => [record.id, record]));
  const take: StoredRecord[] = [];
  const result: ImportResult = { added: 0, updated: 0, skipped: 0 };
  for (const record of incoming) {
    const ours = existing(collection, record.id, local);
    if (!ours) {
      take.push(record);
      // A deletion of something we never had is remembered, not counted.
      if (record.deletedAt) result.skipped += 1;
      else result.added += 1;
    } else if (isNewer(record, ours)) {
      take.push(record);
      result.updated += 1;
    } else {
      result.skipped += 1;
    }
  }
  return { take, result };
}

/**
 * Merge a backup file into this account's storage.
 * @returns Counts for the classes (sessions): added, updated, skipped.
 * @throws When the file is not a Studere backup.
 */
export async function importBackup(file: File): Promise<ImportResult> {
  const backup = parse(await file.text());

  const sessions = merge("sessions", backup.sessions, getRawStoredSessions() as StoredRecord[]);
  putSessionsVerbatim(sessions.take);

  const materias = merge("materias", backup.materias, getCachedMaterias());
  putMateriasVerbatim(materias.take);

  mergeAttemptRecords(backup.attempts);
  await flushStorageWrites();
  return sessions.result;
}
