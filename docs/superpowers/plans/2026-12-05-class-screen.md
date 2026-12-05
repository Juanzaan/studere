# Class Screen Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the class screen from a document with seven tabs into a short study session: one-line header with a "⋯" menu, four fixed views (Estudiar by default), one page scroll, a one-question quiz with a confidence tap and "Escuchalo en mm:ss", and Stude as a bottom bar + sheet on phones and a docked panel on desktop.

**Architecture:** `components/session-detail.tsx` stays the orchestrator (state, persistence, handlers) but renders views instead of panels. The view is a URL param (`?vista=`) parsed by a pure module (`lib/class-views.ts`). The page's own `<main>` (app-shell) is the only scroller; the view bar is `position: sticky` inside it. Stude's chat body is extracted from the floating popup into one component used by the phone sheet and the desktop dock.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind 4, Vitest + Testing Library (happy-dom), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-materias-design.md`, section "Class screen redesign" (approved). Evidence and rationale: `/home/user/reports/Rediseño de la pantalla de clase.md` (research report; where it goes beyond the spec, this plan says so).

## Global Constraints

- One-line header with a "⋯" menu: Destacar, Exportar, Eliminar last in red (with confirmation). Modo foco also lives in the menu.
- Single page scroll; sticky bar of 4 views: **Estudiar** (default), **Clase** (resumen + conceptos + transcripción), **Mapa**, **Notas** (notas + tareas). "Insights" is folded into concepts.
- The view is kept in `?vista=` with values `estudiar | clase | mapa | notas`.
- Quiz one question at a time, a confidence tap before answering, and "Escuchalo en mm:ss" after answering.
- Stude: bottom bar + sheet on phones, docked panel on desktop. It never covers content.
- Minutes are shown or cited only when `session.transcriptTimed` is true (existing rule in `lib/transcript-excerpt.ts`).
- The four view labels fit a 360 px wide screen with no horizontal scroll.
- Full heights use `dvh`/`svh`, never `100vh`. No nested scroll box in the page; `overscroll-behavior: contain` only on real overlays (the Stude sheet, the desktop dock).
- View bar follows the WAI-ARIA tabs pattern: `tablist`/`tab`/`tabpanel`, Left/Right arrows, Home, End.
- Nothing that exists today is removed: bookmarks, comments, "agregar flashcard" from a segment, exercise evaluation (text + photo), flashcard spaced repetition, Pomodoro focus mode, exports (Markdown, CSV), chat history per class, Stude charts.
- UI copy in Rioplatense Spanish with voseo; code, comments, commits in English.

## Review Focus

1. A class with no timed transcript (pasted text, notes, old classes): no minute chip and no "Escuchalo en…" anywhere. → Task 1 `quizMinute returns null when the transcript is not timed`; Task 4 `hides Escuchalo when the class has no timed transcript`.
2. A class with no quiz and no flashcards (old or text-only generation): opening it must not land on an empty Estudiar. → Task 1 `defaults to clase when there is nothing to study`.
3. A bookmarked or shared link with an unknown or old `?vista=` (e.g. `quiz`, `resumen`, garbage): opens a valid view. → Task 1 `maps old panel names and garbage`.
4. The Stude bar on a phone covering the last line of the page, or the sheet trapping Back: the last line stays visible above the bar; Back/Escape closes the sheet before leaving the page. → Task 6 `reserves the bar height at the end of the page` and `Escape closes the sheet and returns focus to the bar`.
5. Rapid answers in the quiz (double tap, answering before picking confidence): one attempt per question, never two; confidence is optional and defaults to none. → Task 4 `records one attempt per question even on double tap`.

---

### Task 1: View model and quiz minute

**Files:**
- Create: `frontend/lib/class-views.ts`
- Test: `frontend/src/tests/unit/class-views.test.ts`

**Interfaces:**
- Produces:
  - `type ClassView = "estudiar" | "clase" | "mapa" | "notas"`
  - `const CLASS_VIEWS: readonly { id: ClassView; label: string }[]` with labels `Estudiar`, `Clase`, `Mapa`, `Notas` in that order.
  - `parseVista(param: string | null | undefined, session: Pick<StudySession, "quiz" | "flashcards">): ClassView`
  - `quizMinute(session: Pick<StudySession, "transcript" | "transcriptTimed">, item: Pick<QuizItem, "question" | "explanation" | "options" | "correct">): { seconds: number; label: string } | null`

- [ ] **Step 1: Write the failing tests**
  - `parseVista` returns the param when valid (`"mapa"` → `"mapa"`).
  - `maps old panel names and garbage`: `quiz`, `flashcards` → `estudiar`; `summary`, `resumen`, `insights` → `clase`; `mindmap` → `mapa`; `notes`, `tasks` → `notas`; `"xyz"` and `null` → the default.
  - `defaults to clase when there is nothing to study`: no param, `quiz: []`, `flashcards: []` → `"clase"`; with one quiz item → `"estudiar"`. An explicit valid param wins over the default either way.
  - `quizMinute returns null when the transcript is not timed`.
  - `quizMinute picks the segment that best matches the question and correct answer`: three timed segments (`00:01:10`, `00:23:41`, `00:40:02`), the middle one sharing the most content words (accent- and case-insensitive, words of 4+ letters) with question + correct option + explanation → `{ seconds: 1421, label: "23:41" }`. Labels are `m:ss` under an hour and `h:mm:ss` from an hour on.
  - Returns null when no segment shares at least 2 content words.
- [ ] **Step 2: Run** `npx vitest run src/tests/unit/class-views.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** in `lib/class-views.ts`. Reuse `timestampSeconds` from `lib/transcript-excerpt.ts` and the text normalisation already used by `lib/item-ids.ts` (`normalizeKey` or its building blocks) rather than a new normaliser. Score = count of shared distinct content words; ties go to the earlier segment.
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Commit** `feat: class view model and quiz minute lookup`.

### Task 2: Sticky view bar and `?vista=`

**Files:**
- Create: `frontend/components/class/class-view-bar.tsx`, `frontend/src/shared/hooks/useClassView.ts`
- Test: `frontend/src/tests/unit/components/ClassViewBar.test.tsx`, `frontend/src/tests/unit/hooks/useClassView.test.tsx`

**Interfaces:**
- Consumes: Task 1 `ClassView`, `CLASS_VIEWS`, `parseVista`.
- Produces:
  - `ClassViewBar({ active, onChange, panelId }: { active: ClassView; onChange: (v: ClassView) => void; panelId: string })` — renders `role="tablist"` with `aria-label="Vistas de la clase"`; each tab has `id="class-tab-<view>"`, `aria-controls={panelId}`, `aria-selected`, roving `tabIndex`.
  - `useClassView(session): [ClassView, (v: ClassView) => void]` — reads `?vista=` with `useSearchParams`, writes with `router.push(\`?vista=${v}\`, { scroll: false })` keeping other params, so Back returns to the previous view.

- [ ] **Step 1: Failing tests**
  - Bar: renders 4 tabs in order with the labels from `CLASS_VIEWS`; the active one has `aria-selected="true"` and `tabIndex=0`, others `-1`; ArrowRight from the last wraps to the first and calls `onChange`; ArrowLeft, Home, End likewise; focus moves with the selection.
  - Bar: the root has classes making it sticky (`sticky top-0`) and no horizontal overflow utilities (`overflow-x-auto` absent); each tab has `flex-1` so 4 labels share the width.
  - Hook: with `?vista=mapa` returns `"mapa"`; setter calls `router.push` with `?vista=notas` and `{ scroll: false }`, preserving an existing unrelated param.
- [ ] **Step 2: Run** both → FAIL.
- [ ] **Step 3: Implement.** Mock `next/navigation` in tests as other component tests do.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: sticky class view bar synced with ?vista=`.

### Task 3: One-line header with "⋯" menu

**Files:**
- Modify: `frontend/src/domains/sessions/components/SessionHeader.tsx`
- Test: `frontend/src/tests/unit/components/SessionHeader.test.tsx` (update)

**Interfaces:**
- Consumes: `ActionMenu` from `components/materias/action-menu.tsx`, `DialogShell` from `components/materias/dialog-shell.tsx`.
- Produces: `SessionHeader` keeps its current props (`session`, `starred`, `onToggleStarred`, `onExportMd`, `onExportCsv`, `onDeleteConfirm`, `onFocusMode`, `materiaChip`); `confirmDelete`, `onDeleteClick`, `onDeleteCancel` are removed — the header owns its confirmation dialog.

- [ ] **Step 1: Failing tests**
  - One row: back link ("Volver"), the title (truncated with `truncate`, full title in `title` attribute), and a "Más acciones" button. Materia chip and the class date (`classDate`, formatted `d MMM` in es-UY) render in small text under the title.
  - Menu items, in order: `Destacar` (or `Quitar de destacadas` when starred), `Modo foco`, `Exportar Markdown`, `Exportar CSV`, `Eliminar` — the last has the danger style.
  - `Eliminar` opens a dialog "¿Eliminar esta clase?" with "Eliminar" and "Cancelar"; confirming calls `onDeleteConfirm` once; Cancel closes without calling.
  - The source file name is not in the header.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (update the call site in `session-detail.tsx` to the new props). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: one-line class header with an actions menu`.

### Task 4: Quiz one question at a time

**Files:**
- Modify: `frontend/components/quiz-viewer.tsx`
- Test: `frontend/src/tests/unit/components/QuizViewer.test.tsx` (create or extend)

**Interfaces:**
- Consumes: Task 1 `quizMinute`; existing `saveItemAttempt`, `saveQuizAttempt`, `itemId`.
- Produces: `QuizViewer` gains props `session: Pick<StudySession, "transcript" | "transcriptTimed">` and `onListen?: (seconds: number) => void`. Existing props stay.

- [ ] **Step 1: Failing tests**
  - Shows one question with "Pregunta 1 de N" and a progress bar; the next question appears only after "Siguiente".
  - Confidence row "¿Qué tan segura/o estás?" with `Segura/o`, `Dudo`, `Adiviné` (single choice, optional); answering after picking `Dudo` saves an item attempt with `confidence: "unsure"`; answering without picking saves no `confidence`.
  - After answering: the correct option is marked, the explanation shows, and `Escuchalo en 23:41` appears when `quizMinute` finds a segment; clicking it calls `onListen(1421)`.
  - `hides Escuchalo when the class has no timed transcript`.
  - `records one attempt per question even on double tap`: two quick clicks on an option → `saveItemAttempt` called once; options are disabled after the first.
  - End screen: score `X de N` and, when at least 3 answers had a confidence, the line `Marcaste "Segura/o" en A y acertaste B.` (calibration over the "sure" answers only); "Reintentar" reshuffles as today and calls `saveQuizAttempt` once per completed round.
  - Legacy items without options keep the current text fallback.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: one-question quiz with confidence and a link to the minute`.

### Task 5: Views, one page scroll, insights folded into concepts

**Files:**
- Modify: `frontend/components/session-detail.tsx`, `frontend/components/session-panels/SummaryPanel.tsx`, `frontend/components/session-panels/InsightsPanel.tsx` (becomes the "Para tener en cuenta" list inside Clase)
- Create: `frontend/components/class/estudiar-view.tsx`, `frontend/components/class/clase-view.tsx`
- Delete: `frontend/src/domains/sessions/components/FocusPanelSwitcher.tsx`, `ConceptsSidebar.tsx` and their tests/exports once unused
- Test: `frontend/src/tests/unit/components/SessionDetailViews.test.tsx`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: `EstudiarView({ session, onListen, ...existing quiz/flashcard handlers })`, `ClaseView({ session, seekTo, ...existing summary handlers })`.

Layout decisions (spec + report):
- No inner scroll container: remove the `overflow-y-auto` panel box and the resizable concepts sidebar; the page scrolls in app-shell's `<main>`, and `ClassViewBar` is sticky at its top.
- **Estudiar**: a compact notice at the top when a pending task is due in ≤ 3 days ("Tenés N tarea(s) para esta semana" linking to Notas); then a two-option segmented control `Quiz | Flashcards` (Quiz first; Flashcards first when the class has no quiz); each with its existing empty state.
- **Clase**: in this order — Resumen (existing SummaryPanel body), Conceptos clave (each concept as a card; insights rendered below them as "Para tener en cuenta"), Transcripción as its own section with its heading, search and per-segment actions (no longer a collapsed bar at the end of the summary). Content width capped at `max-w-[70ch]` and centred.
- **Mapa**: existing `MindMapCanvas`.
- **Notas**: `NotesPanel`, then `TasksPanel` with exercise evaluation unchanged.
- "Escuchalo" from the quiz switches to `clase` and sets `seekTo`, so the transcript opens on that segment and scrolls it into view.
- The view container is `role="tabpanel"` with `id` = the bar's `panelId` and `aria-labelledby="class-tab-<view>"`; the existing aria-live announcement says the view label.
- Focus mode (Pomodoro) keeps hiding the header; the view bar stays.

- [ ] **Step 1: Failing tests** (render `SessionDetail` with a fixture session, mock router/search params)
  - No `?vista=` and a quiz → Estudiar is selected and shows "Pregunta 1 de".
  - `?vista=clase` → sections "Resumen", "Conceptos clave", "Transcripción" in that order; an insight's label appears under "Para tener en cuenta"; no element with `overflow-y-auto` wraps the view.
  - Clicking "Escuchalo en 23:41" in Estudiar selects Clase and marks the segment at `00:23:41` as the target (the attribute SummaryPanel already uses for a cited minute).
  - `?vista=notas` shows the notes and the tasks; a due task shows the Estudiar notice.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; remove dead code (FocusPanelSwitcher, ConceptsSidebar, drag-to-resize, PANEL_LABELS). **Step 4: Run** the new test and the whole unit suite → PASS.
- [ ] **Step 5: Commit** `feat: four class views on one page scroll`.

### Task 6: Stude as bottom bar + sheet (phone) and docked panel (desktop)

**Files:**
- Create: `frontend/components/stude/stude-chat.tsx` (messages, input, send logic, chart detection — extracted from `stude-chat-popup.tsx`), `frontend/components/stude/stude-sheet.tsx`, `frontend/components/stude/stude-dock.tsx`
- Modify: `frontend/components/session-detail.tsx`; delete `frontend/components/stude-chat-popup.tsx` once unused (keep `stude-chart-window.tsx`)
- Test: `frontend/src/tests/unit/components/StudeSheet.test.tsx`, `StudeDock.test.tsx`, and move existing popup tests to `StudeChat`

**Interfaces:**
- Produces: `StudeChat({ session, chatHistory, onChatUpdate, initialMessage, onChartDetected })` — same behaviour as the popup's body today; the latest assistant reply sits in an `aria-live="polite"` region.
- Phone (< `lg`): a fixed bar at the bottom "Preguntale a Stude" (height 56 px + `env(safe-area-inset-bottom)`); the page reserves that height with bottom padding so the last line is never covered. Tapping opens `StudeSheet`: `role="dialog"`, `aria-modal`, two heights (`50dvh` and `92dvh`) toggled by a handle button ("Agrandar"/"Achicar"), its own scroll with `overscroll-behavior: contain`, focus trapped; Escape, the close button and the browser Back button close it (push a history entry on open, close on `popstate`), returning focus to the bar; the page keeps its scroll position.
- Desktop (≥ `lg`): `StudeDock` is a right column (`w-[360px]`, sticky, `h-[calc(100dvh-…)]`) beside the view content, collapsible to a 44 px rail with "Mostrar Stude"/"Ocultar Stude"; open or closed is remembered per browser in `localStorage` (`studere.stude-dock`); the centre column shrinks, nothing overlaps.
- "Preguntarle a Stude" actions that exist today (from a transcript segment) open the sheet on phones and the dock on desktop with the prefilled message.

- [ ] **Step 1: Failing tests**
  - `reserves the bar height at the end of the page`: on a phone viewport (mock `matchMedia`), the page container has the bottom-padding class and the bar is rendered.
  - Tapping the bar opens a dialog named "Stude"; "Agrandar" switches to the full height class.
  - `Escape closes the sheet and returns focus to the bar`; a `popstate` also closes it.
  - Desktop: the dock renders as a complementary region "Stude", collapses and expands, and remembers the state across remounts.
  - Sending a message from the sheet calls `onChatUpdate` with the new history (moved popup tests keep passing).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: Stude as a bottom sheet on phones and a docked panel on desktop`.

### Task 7: e2e, docs, phone check

**Files:**
- Modify: `frontend/e2e/session-detail.spec.ts`, `flashcard-flow.spec.ts`, `critical-flows.spec.ts`, `ai-generation-flow.spec.ts`, `audio-transcription-flow.spec.ts` (old tab names → views), `frontend/e2e/README.md`, `CHANGELOG.md`, `AGENTS.md` if it describes the class screen
- Test: full suites

- [ ] **Step 1:** Update every e2e reference to the old panels (`Resumen IA`, `Flashcards` tab, `Quiz` tab, `Mapa Mental`, `Mis Notas`, `Tareas`, `Insights`) to the new views and the one-question quiz. Add to `session-detail.spec.ts`: `opens on Estudiar`, `?vista=clase deep link`, `Back returns to the previous view`, and at 360×800 `the four views fit without horizontal scroll` (`scrollWidth <= clientWidth` on the tablist). Mark specs that cannot run here (no Clerk test user) with ⏳ in the README legend.
- [ ] **Step 2: Run** `npm run typecheck`, `npx eslint .` (0 errors), `npx vitest run`, `npm run build` → all pass; `npx playwright test --list` on the touched specs compiles.
- [ ] **Step 3:** Local visual check at 360×800 and 1440×900 with the temporary-page technique used before (route outside `(app)`/`dev`, Clerk requests aborted, proxy bypass not committed): header one line, bar sticky while scrolling, Stude bar not covering the last line, dock beside content. Screenshots to the plan workspace.
- [ ] **Step 4:** One CHANGELOG entry "Pantalla de clase." in the existing style.
- [ ] **Step 5: Commit** `docs: class screen redesign` and push.
