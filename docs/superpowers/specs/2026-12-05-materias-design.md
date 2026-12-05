# Materias: una carpeta por materia, con su programa (fase 1)

## Intent
Today each class stands alone: its subject is free text, its date is the upload date, and nothing
connects it to the rest of the semester. The owner wants a folder per subject ("materia") that a
student creates once, optionally feeding it the course programme (topics per week) and the
bibliography, so every recorded class lands in its place in the semester, with its real date and
what it covered. Later phases build on this: Stude answering across the whole materia, a mixed
review before exams, filling classes that were not recorded, and books. This phase builds the
folder and moves storage so a whole semester fits.

The class screen redesign from the research report (`/home/user/reports/Rediseño de la pantalla de clase.md`)
runs as a parallel track in the same phase; it does not depend on materias.

## Goals
- Create a materia: name, semester, optional programme (pasted text, photo, PDF, CSV) and bibliography list.
- The programme becomes an editable list of weeks and topics, reviewed by the student before saving.
- Each class has a real class date (defaults to today), a short "de qué se habló" (filled from the
  summary, editable), and sits in a week (from its date) and 0–2 topics (suggested by the AI).
- Materia page: the programme as a checklist (visto / sin clase / próximo), several classes per week,
  a "Fuera de programa" group, bibliography, "Mover a…" per class.
- Existing classes are grouped into materias by their current subject text, with nothing lost.
- Storage moves to IndexedDB so a semester (and later book PDFs) fits; export/import of a JSON backup.

## Non-goals (this phase)
- Stude across the materia, mixed review, filling gaps, book PDFs, open-licence books (phases 2–4).
- Server storage and sync across devices (planned before phase 4).
- Excel parsing (ask for CSV), drag-and-drop on phones.
- Sharing materias with other people.

## Anti-goals
- Losing or duplicating any existing class during the move to IndexedDB or the grouping into materias.
- Saving anything the AI extracted from a programme without the student seeing and editing it first.
- An AI suggestion moving a class the student placed by hand.
- Extra AI calls or charges per class just to place it (placement rides on the existing generate call).

## Constraints
- Stack and rules in `AGENTS.md`: Clerk, quotas (`chargeQuota` after validation and cache), normalize-on-read,
  docs updated in the same commit, Spanish (voseo) UI, English code and commits.
- Privacy text and landing promise classes stay on the device: still true in this phase (IndexedDB).
- Serverless body limit ~4 MB per request; programme images are downscaled client-side.

## Approaches (storage)
- A. Keep localStorage (~5 MB): rejected, 4–5 materias of 15 classes overflow it.
- **B. IndexedDB now, server later (picked by the owner).** Fits a semester and book PDFs; privacy text
  unchanged; one device only until the server phase. ~3–4 days, shipped first on its own.
- C. Server DB now: sync across devices, but 1–2 weeks and a rewrite of privacy/landing promises.

## Design (decided)
**Data.** New `Materia { id, name, semester, createdAt, updatedAt, deletedAt?, topics, weeks, bibliography,
programmeSource? }`, `Week { id, index, label, startDate?, topicIds }`, `Topic { id, title, unit?, order }`,
`BibItem { id, raw, author?, title?, year?, bookId? }`. Topics and weeks are separate because many programmes
list units without a calendar. `StudySession` gains optional `materiaId`, `weekId`, `topicIds`, `classDate`
(local day), `talkedAbout`, `placement: "ai" | "user"`. `course` stays as the display name and is kept in
sync on rename. Quiz items, flashcards and concepts get stable ids (content hash, backfilled on read) and
attempts are recorded per item with confidence, ready for the new quiz and later spaced review.

**Migration.** On read, sessions with a subject get `materiaId = course:<normalized subject>` and
`classDate` from `createdAt`; the materia list is stored materias plus virtual ones derived from those ids,
saved the first time they are edited. Empty subject → "Sin materia". A "Fusionar materias" action fixes typos.

**Storage.** IndexedDB holds sessions and materias; everything is loaded into memory once at start and written
through asynchronously, so `getSessions()` stays synchronous. Old localStorage data is copied, verified, then
removed. `navigator.storage.persist()` is requested. Records carry `updatedAt`/`deletedAt` for a later sync.

**Programme import.** One route, `app/api/import-programme`, taking text or up to 4 images, returning strict
JSON validated with caps (≤30 weeks, ≤12 topics per week, ≤60 bibliography items, bounded strings). Text and
CSV are read in the browser; PDF text with a lazy-loaded PDF reader, scanned pages sent as images. New quota
kind `programme` with low limits; results cached by content hash. Always followed by an editable review
screen; if extraction fails, an empty editable skeleton.

**Placement.** The week comes from the class date when weeks have dates; otherwise the AI picks it. Topics are
chosen inside the existing generate call (the topic list goes in the prompt, `topicIds` come back). Placed by
hand = never moved by the AI.

**Navigation.** Sidebar section "Materias" above the recent list; `/materias` and `/materias/[id]`; classes keep
`/sessions/[id]`. The class header shows a chip "Física I · Semana 4" linking to the week. The composer
replaces the free-text subject with a materia picker ("Nueva materia" inline), a class date, and the week
(auto, editable); opened from a materia it comes preselected. Library gets "por materia" grouping.

## Class screen redesign (parallel track)
One-line header with a "⋯" menu (Destacar, Exportar, Eliminar last in red); single page scroll with a
sticky bar of 4 views (Estudiar by default, Clase = resumen + conceptos + transcripción, Mapa, Notas + tareas);
quiz one question at a time with a confidence tap and "Escuchalo en mm:ss"; Stude as a bottom bar and sheet
on phones and a docked panel on desktop. "Insights" is folded into concepts. The view is kept in `?vista=`.

## Build order (each step shippable)
1. Item ids and per-item attempts (normalizer backfill, tests).
2. IndexedDB storage behind the current API, migration, JSON backup.
3. Materia types and storage, virtual materias, new session fields.
4. Materia page with manual weeks, sidebar, composer picker and date (no AI).
5. Programme import: text, then photo, then PDF, each with review.
6. Topic placement in the generate call, "Mover a…".
7. In parallel: class screen redesign, split by file from the materia work.

## Owner decisions after the builder check
- **No AI in this phase.** The owner is reworking Stude and the AI separately; programme extraction by AI
  (step 5's AI route) and AI topic placement (step 6) move to that rework. This phase ships: weeks and
  topics entered by hand or imported from a CSV/pasted table (columns semana, fecha, tema) parsed without AI,
  the week taken from the class date, and topics picked by hand. Data fields (`topicsPlacement`, etc.) stay
  so the AI can fill them later.
- **Deleting a materia** moves its classes to "Sin materia". A separate, explicit option
  ("Borrar también sus N clases", with confirmation) deletes them too.
- **Privacy text:** replace "localStorage" with "el almacenamiento de tu navegador" (and the English
  equivalent) in `lib/legal/privacy-es.ts` and `privacy-en.ts`, and update the policy date. The promise
  is unchanged: IndexedDB is also storage inside the browser, on the device.

## Calls made after the builder check (owner can override)
- **Placement:** two flags, `weekPlacement` and `topicsPlacement` (`"ai" | "user"`). Keeping a suggestion
  leaves it `ai`; changing it by hand (composer or "Mover a…") makes it `user`, and the AI never touches a
  `user` field again. Without dated weeks the composer shows "La semana se elige al generar".
- **Status** is derived, on topics: *visto* when a class is tagged with it; for dated weeks, a past week with
  no class is *sin clase* and a future one *próximo*; undated programmes show only *visto / pendiente*.
  One stored override per week: "Sin clase (feriado/no hubo)", so it stops counting as a gap.
- **Merge:** the target materia keeps its programme; the source's classes move to it with week/topic
  cleared and placement reset to `ai`, then the source is soft-deleted.
- **Backup import** merges by id, newest `updatedAt` wins, tombstones respected; the file is versioned and
  includes materias, sessions and all attempts.
- **Attempts** (quiz, flashcards, per item) move to IndexedDB with the rest; no 200 cap. The existing
  aggregates stay for the Estadísticas page, derived from the per-item records for new attempts.
- **Scoped per Clerk user:** one database per user id. Legacy unscoped data is migrated into the first
  account that signs in on that browser (same as today's behaviour, where it is visible to whoever signs in).
- **Semester** is structured: year + period (`1`, `2`, `anual`, `verano`), shown as "1er semestre 2027";
  virtual materias get it from their oldest class. The sidebar lists current materias first and folds past ones.
- **Class screen redesign** is planned and shipped as its own plan after this one (AGENTS: one track per
  session), touching different files.

## Left to the builder
Visual details of the materia page and checklist within the app's existing tokens; exact quota numbers
(start at 3/day per user for imports); which PDF reader package (check `package.json` first); copy wording.

## Risks
Storage migration bugs (mitigated by verify-before-delete and tests), messy programmes (review screen),
holidays and real dates (store dates, never compute start + 7n), timezone drift on class dates (local day keys),
duplicate materias from typos (merge), stale docs and legal text, E2E selectors that change with the redesign.
