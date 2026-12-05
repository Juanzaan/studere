/**
 * Materia ("subject folder") data model: one per subject, with its programme
 * (weeks and topics) and bibliography. Classes point at a materia through
 * `StudySession.materiaId`; see `lib/materias.ts` for the operations.
 */

import { normalizeKey } from "@/lib/session-normalizer";

export type Topic = {
  id: string;
  title: string;
  unit?: string;
  order: number;
};

export type Week = {
  id: string;
  index: number;
  label: string;
  /** Local day the week starts (YYYY-MM-DD); absent for undated programmes. */
  startDate?: string;
  topicIds: string[];
  /** "No hubo clase" (holiday): a past week without a class is not a gap. */
  noClass?: boolean;
};

export type BibItem = {
  id: string;
  raw: string;
  author?: string;
  title?: string;
  year?: string;
  bookId?: string;
};

export type SemesterPeriod = "1" | "2" | "anual" | "verano";

export type Materia = {
  id: string;
  name: string;
  semester: { year: number; period: SemesterPeriod };
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  topics: Topic[];
  weeks: Week[];
  bibliography: BibItem[];
  programmeSource?: { fileName: string; kind: "text" | "csv" | "pdf" | "image"; importedAt: string };
};

export type TopicStatus = "visto" | "sin-clase" | "proximo" | "pendiente";

/** Prefix of the ids of materias derived from a class's subject text. */
export const VIRTUAL_MATERIA_PREFIX = "course:";

/**
 * The materia id a class's subject text maps to: `course:` + the subject
 * folded for case, accents and spacing, so "Álgebra Lineal" and
 * "algebra lineal" land in the same materia. An empty subject gives `""`
 * ("Sin materia"). Text in other scripts keeps its own (lowercased) key, as
 * item ids do, instead of collapsing into "Sin materia".
 */
export function virtualMateriaId(course: string): string {
  const text = typeof course === "string" ? course : "";
  const key = normalizeKey(text) || text.toLowerCase().replace(/\s+/g, " ").trim();
  return key ? `${VIRTUAL_MATERIA_PREFIX}${key}` : "";
}

/**
 * A programme as read from a file by `/api/import-programme`, before it gets
 * ids (`programmeToMateria` in `lib/materias.ts`). Validated and capped by
 * `validateProgramme` (`lib/server/programme.ts`).
 */
/** Longest programme text `/api/import-programme` accepts (about 15 pages of a PDF). */
export const MAX_PROGRAMME_TEXT = 40_000;
/** Photos or scanned PDF pages per programme import. */
export const MAX_PROGRAMME_IMAGES = 4;
/** Decoded bytes of all the photos of one import together: base64 adds a third, so the body stays under ~4 MB. */
export const MAX_PROGRAMME_IMAGES_BYTES = Math.floor(2.8 * 1024 * 1024);

export type ProgrammeDraftTopic = { title: string; unit?: string };
export type ProgrammeDraft = {
  weeks: { index: number; label: string; startDate?: string; topics: ProgrammeDraftTopic[] }[];
  topicsWithoutWeek: ProgrammeDraftTopic[];
  bibliography: { raw: string; author?: string; title?: string; year?: string }[];
};
