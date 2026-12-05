# App structure: navigation, Inicio, materia, Preparar parcial — design

Date: 2026-12-05. Source: whole-app design critique of the same date (two independent reviews over 53 screenshots at 360x800 and 1440x900, plus source). Owner decisions taken in chat are marked **(owner)**.

## Why
The materia week is the product's spine, but only the materia page knows it. Inicio is a flat list of recordings with stats that lead nowhere; the night before a parcial the student opens classes one by one; navigation carries pages that duplicate others. The critique scored the app 22/40 (Acceptable). This phase fixes the structure; the class screen keeps its own approved plan (`docs/superpowers/plans/2026-12-05-class-screen.md`), and a later "visual base" phase handles buttons, tap targets, type scale and input borders.

## Goals
- A student opening the app sees what to do now: continue the last class, what is due this week, where each materia stands, when the parcial is.
- The materia page opens on the current week and helps prepare a parcial.
- Navigation matches the product: Materias is first-class, duplicates are gone, phones navigate with the thumb.
- One date per class everywhere; one word ("clase") for one object.

## Non-goals
- The class screen (own plan). Visual base pass (later phase). Billing logic, Integraciones content (the page stays, see below). New AI features: "Preparar parcial" reuses existing quiz items and attempts; no new generation call.

## Anti-goals
- Hiding anything a student uses today (Destacadas and Próximos content stays reachable, just elsewhere).
- Inicio turning into a dashboard of zeros for a new account.

## Decisions

### Navigation
- Order: **Inicio · Materias · Biblioteca · Estadísticas** **(owner: Materias top-level, Destacadas and Próximos out of nav)**. Footer: Tutorial · Integraciones · Privacidad · Términos (Integraciones stays as a page — the owner did not choose to remove it — but leaves the main list).
- `/starred` becomes a redirect to `/library?filtro=destacadas`; Biblioteca's filter row: Todas · Destacadas · Por materia **(owner)**.
- `/upcoming` becomes a redirect to `/dashboard#esta-semana`; its content moves to Inicio's "Para esta semana" and to a "Tareas" block on each materia page; tasks become tickable there with an undo toast **(owner)**.
- Avatar menu (desktop and phone): Tu plan, Tema, Animaciones (the motion toggle leaves the topbar), Copia de seguridad, Salir **(owner: Tu plan to avatar)**.
- Sidebar Recientes: 3 items, no "Filtrar recientes" field (the topbar search is the one search).
- **Phone: bottom tab bar** Inicio · Materias · [+ Nueva clase] · Biblioteca · Stats, 56 px + safe-area, replacing the hamburger drawer **(owner)**. Hidden on `/sessions/[id]` (the class screen's Stude bar takes that slot). The center "+" opens the composer.

### Inicio (order, phone; desktop puts 2–3–5 in the main column and 4–6 in a right rail)
1. Greeting (one line) + **Nueva clase** button.
2. **Seguí estudiando**: last opened class (title, materia chip, "N preguntas · N tarjetas") with "Estudiar" → `/sessions/<id>?vista=estudiar` (falls back to the plain URL until the class-screen plan ships).
3. **Para esta semana** (`#esta-semana`): pending tasks due ≤ 7 days (tickable, undo toast), each current materia's week ("Álgebra · Semana 7 · Diagonalización"), and a parcial countdown when a materia has a parcial week ahead ("Parcial de Álgebra en 12 días").
4. **Tus materias**: current-semester rows with the "temas vistos" bar.
5. **Clases recientes**: 5 rows + "Ver todas" → Biblioteca. No filter chips.
6. Streak as one line, only when > 0.
- The stats tiles and the Stude promo card leave Inicio. Quota shows only inside the composer, or as a banner when below 20 %; a failed quota fetch shows nothing on Inicio.
- Empty account: "Empezá por tu materia: subí el programa (foto o PDF)" (primary) → "o subí tu primera clase" → "Cargar clases de ejemplo". No zeros, no streak, the composer does not auto-open.

### Composer "Nueva clase"
- Opens as a bottom sheet on phones and a dialog on desktop (reusing `DialogShell`), from Inicio, the bottom bar "+", Biblioteca and a materia (preselected). `?nueva=1` keeps working.
- Field order: source (Grabar · Archivo o foto · Pegar apuntes) → materia → fecha → título (optional; derived from the file name, else "<Materia> — clase N"). "Con IA" moves under "Opciones" with "Solo guardar, sin generar material". The amber "falta contenido" warning appears only after a submit attempt. The template label is removed.

### Materia page
- Order: header (name, semester, temas bar, Grabar clase) → **Esta semana** (highlighted, `aria-current`) → **Preparar parcial** (when a parcial week is within 21 days) → Próximas semanas → **Semanas anteriores** (collapsed, with a gap line "3 temas sin ver: …") → Tareas de la materia → Bibliografía. Undated programmes keep the current order.
- A parcial week is a week whose label matches `/parcial|examen|prueba|revisi[oó]n/i`. Topics in scope: every topic of the weeks since the previous parcial week (or the start) up to it.
- **Preparar parcial** block: "Parcial en N días" · topics in scope with their status · the classes covering them · "Repasar" → a mixed quiz page `/materias/[id]/repaso` built from the quiz items of those classes, prioritising items answered wrong or marked unsure (existing `ItemAttempt`s), max 15 questions · count of "Dudo" items. The repaso page reuses the one-question `QuizViewer` from the class-screen plan if it has shipped, otherwise the current viewer.
- Topic status vocabulary: Visto · Sin ver · Próximo; the week-level "Feriado / no hubo clase" stays. The repeated sentence "Sin clases grabadas esta semana" is removed when topics already say it.

### Consistency
- Every displayed class date is `classDate ?? createdAt`, formatted "5 dic" (year added when not the current year), and lists sort by it.
- UI copy says "clase", never "sesión". "FAV" header removed; "Quizzes" → "Quiz hechos".

### Login (owner: light)
- Auth pages move to the app's light paper theme and label style; keep the headline, the three trust checks and "Probalo 7 días gratis · Sin tarjeta"; "Continuar con Google" first; fix the phone horizontal overflow and the motion toggle covering text.

## Approaches considered
1. **Restructure in place (chosen)**: keep routes and components, reorder and move sections, add two blocks (Para esta semana, Preparar parcial), redirect the two retired pages. Smallest diff, every step shippable.
2. New "semana" home built around a calendar: stronger concept, but needs class schedules the app does not store yet.
3. Leave pages, only polish: does not fix the IA problems the critique found.

## Left to the builder
Exact visual treatment within the existing tokens; empty/loading states of the new blocks; the right-rail breakpoint; how the bottom bar coexists with the existing tutorial overlay.
