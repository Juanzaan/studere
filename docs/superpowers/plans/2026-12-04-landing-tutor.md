# Landing tutor companion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the landing's koi into a companion: a pixel tutor ("el profe") who is a koi while you scroll and a person pointing at things when you stop, an opt-in walkthrough for fast scrollers, livelier koi, and a whale finale that eats the word "Studere".

**Architecture:** Everything stays in `frontend/public/landing.html` (static page, inline script, no libraries), inside the existing "Pond" script, which owns the fixed canvas. State the tests can read is mirrored on `<html>` as `data-profe` (`koi|assemble|tutor|disassemble`), `data-tour` (`offer|on`) and `data-finale` (`word|whale|done`), plus a read-only `window.__pond` with `{fish:[{x,y,mode}], profe:{x,y,mode}}`.

**Tech Stack:** HTML/CSS/vanilla JS, 2D canvas; Playwright for tests.

**Spec:** `docs/superpowers/specs/2026-12-04-landing-tutor-design.md`

## Global Constraints

- Nothing moves the page unless the visitor pressed **Mostrame**.
- Canvas never takes pointer events; only the bubble's buttons do. The closing CTA is never covered.
- `prefers-reduced-motion: reduce` or no JS: no koi, no profe, no offer, no finale.
- Offer at most once per visit (`sessionStorage` key `studere-tour`); finale once per visit, replays on click in the band's empty space.
- Copy in Rioplatense Spanish with voseo; offer text: "¿Vas rápido? Te muestro lo importante en 20 segundos." Buttons: "Mostrame", "No, gracias", "Salir".
- Koi cells 7 px (6 px under 700 px wide); profe ~12×18 cells.
- The "Esconder los peces" toggle hides koi, profe and finale.

## Review Focus

- Resizing or rotating the phone mid-tour: the tour continues at the right stops (stops are re-measured per step, not cached).
- Tour starting while "De una clase" is pinned: stop 2 scrolls to each pinned step instead of clicking tabs out of sync.
- Hidden tab mid-tour or mid-finale: animation pauses and resumes, the tour timer does not skip stops.
- Visitor clicks a tab or the flashcard while the profe points at it: the click works and the profe does not fight it.
- Phone width: the profe sits bottom-left and his bubble never covers the "Probar 7 días gratis" buttons.

---

### Task 1: Landing test project

**Files:**
- Modify: `frontend/playwright.config.ts` (add project `landing`; add `testIgnore: /landing\.spec\.ts/` to the auth projects)
- Create: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Produces: project `landing` (Desktop Chrome, no `storageState`, no `setup` dependency, `baseURL` = `process.env.LANDING_BASE_URL ?? 'http://127.0.0.1:3000'`); helper `restAfterHero(page)` in the spec that scrolls past the hero and waits 1.5 s.

- [ ] **Step 1: Write baseline tests** `loads without errors` (no `pageerror`, no console errors) and `reduced motion shows no pond` (`emulateMedia({reducedMotion:'reduce'})`, `#pond` not visible, `data-profe` absent).
- [ ] **Step 2: Run** `LANDING_BASE_URL=http://127.0.0.1:4599 npx playwright test --project=landing --trace off` — Expected: PASS (both describe today's page).
- [ ] **Step 3: Commit** `test(landing): add a landing project for the static page`.

### Task 2: Koi tune-up and drift fix

**Files:**
- Modify: `frontend/public/landing.html` (Pond script and its CSS; remove `SHAPES`, `data-koi*` attributes, `.koi-say`, scout/morph-to-shape code)
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Produces: `window.__pond` (with `flags:{mate,deckDone,eaten,scares,tourTaken}`); koi cell size constant `C` (7 / 6); `drawFish(f,grid,colors,palette)` and `pair(src,dst)` kept for Task 3.

- [ ] **Step 1: Failing test** `koi do not jump back on scroll`: rest after hero, read `__pond.fish[0].y`, `mouse.wheel(0,400)`, read again within 50 ms; `expect(Math.abs(after-before)).toBeLessThan(12)`.
- [ ] **Step 2: Run, expect FAIL** (today they shift by ~0.6 × scroll).
- [ ] **Step 3: Implement**: no position shift on scroll; scroll velocity instead sets a brief counter-heading tilt and slowdown. Bigger cells and bodies (r 2.6–3.2, len 14–18). Liveliness: random darts (1.8× for 0.4 s every 3–7 s), mild schooling among ambient koi, cursor speed > 1,200 px/s startles them within 200 px, slow cursor attracts, pointer held down for 400 ms calls them. Food and click-to-scatter unchanged.
- [ ] **Step 4: Run, expect PASS** (Task 1 tests still pass).
- [ ] **Step 5: Commit** `feat(landing): livelier koi that keep their place on scroll`.

### Task 3: El profe (koi ↔ tutor) and spots

**Files:**
- Modify: `frontend/public/landing.html` (sprite frames, profe state machine, `.profe-say` bubble CSS, `data-spot` / `data-spot-say` on: hero `#heroCite`, each `[role=tab]`, the Stude answer, `#acuario`, `#precio .plan`, `#preguntas .faq`)
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: `drawFish`, `pair` (Task 2).
- Produces: `profe` object `{x,y,mode,facing,frame}`; `profeTo(target: Element, say?: string): Promise<void>` (assemble if needed, walk beside target, point, show line); `profeKoi(): void` (disassemble). Sprite maps `PROFE.idle[2]`, `PROFE.walk[2]`, `PROFE.point`, `PROFE.wave` (12×18 chars; legend: `h` hair, `g` glasses, `s` skin, `y` sweater marker, `i` trousers ink, `b` book amber).

- [ ] **Step 1: Failing tests** `profe stands up when you stop` (rest after hero → `html[data-profe=tutor]` within 2.5 s and `.profe-say` visible with non-empty text) and `profe swims when you scroll` (then wheel → `data-profe` becomes `koi` within 800 ms).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** the state machine from the spec (0.9 s rest → assemble 0.7 s → walk/point/say; any scroll → disassemble 0.4 s). Spot = `[data-spot]` nearest viewport centre that is in view; each line shown once, later visits only point. Placement: gutter on the target's side at ≥1280 px, otherwise bottom-left with bubble above. Koi mode: swims toward 60% of viewport height on the free side.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(landing): el profe, a koi that turns into a tutor when you stop`.

### Task 4: Fast-scroll offer and walkthrough

**Files:**
- Modify: `frontend/public/landing.html`
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: `profeTo`, `profeKoi` (Task 3); tab buttons and the pinned `#materiales` (`.pinned`, 400vh).
- Produces: `startTour(): void`, `endTour(): void`; stops `[{el:'#hero .hero-frame', act:'cite'}, {el:'#materiales', act:'tabs'}, {el:'#stude .frame', act:'point'}, {el:'#precio .plan', act:'point'}]`, ~5 s each.

- [ ] **Step 1: Failing tests**:
  - `fast scroll offers the tour`: wheel 6×1,200 px in 300 ms after the hero → `html[data-tour=offer]`, buttons "Mostrame" and "No, gracias" visible, first button focused.
  - `the offer never moves the page`: record `scrollY` at offer, wait 2 s, unchanged.
  - `No, gracias closes it for the visit`: click → `data-tour` absent; fast scroll again → no offer.
  - `Mostrame runs the tour and Esc ends it`: click → `data-tour=on`, `scrollY` moves toward the hero frame within 2 s; press Escape → `data-tour` absent and focus is back on the element focused before the offer.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement**: speed > 3,000 px/s for 300 ms → offer (once, `sessionStorage['studere-tour']`). Tour scroll is an eased tween (600–900 ms) to each stop, re-measured per stop; wheel, touchstart, keydown or **Salir** ends it. Stop 1 plays the cite (click `#heroCite`); stop 2 scrolls through the four pinned steps when `.pinned`, else clicks the tabs; progress bar in the bubble. Pauses while `document.hidden`.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(landing): optional 20-second walkthrough with the profe`.

### Task 5: Finale and its variants

**Files:**
- Modify: `frontend/public/landing.html` (pixel font map for "Studere", whale sprite with open/closed mouth, finale sequence)
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: koi particles and `pair` (Task 2), `profe` (Task 3).
- Produces: `finale(): Promise<void>`; `pickFinale(): 'mate'|'deck'|'gold'|'sharks'|'ride'|'whale'` reading flags `matched.mate`, `deckDone`, `eaten>=7`, `scares>=8`, `tourTaken`; `data-finale` progression `word` → `<variant>` → `done`; `html[data-finale-kind]` = the variant.

- [ ] **Step 1: Failing tests** `pickFinale order` (set flags via `window.__pond.flags` and check the result for each of the 6 cases, first match wins), `the whale eats Studere` (scroll to `section.close`, rest → `data-finale` reaches `word`, then `whale`, then `done` within 12 s), `typing mate gives the mate finale` (type "mate" in the hero first → `data-finale-kind=mate`) and `the CTA stays clickable` (during `whale`, `document.elementFromPoint` at the CTA's centre is the CTA or inside it).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement**: koi and profe pixels assemble the word in the band's empty area (avoid the heading, CTA and fine print rects); after 2 s the whale (~4× a koi, ink with marker belly) crosses and swallows the word letter by letter; bubbles; koi re-emerge; profe waves. Variants per the spec's list (mate, deck, gold, sharks, ride, whale), each with its own sprite and sequence ≤ 8 s; "Final secreto N de 6" line under the band. Once per visit; click on the band's empty space replays the same variant.
- [ ] **Step 4: Run, expect PASS** (whole `landing` project).
- [ ] **Step 5: Commit** `feat(landing): whale finale`.

### Task 6: Docs, check, video

**Files:**
- Modify: `frontend/docs/LANDING.md`, `CHANGELOG.md`, `CODING_STANDARDS.md` (JS size note)

- [ ] **Step 1:** Replace the shapeshift bullet with profe, tour and finale bullets; changelog entry; JS size.
- [ ] **Step 2:** Run the `landing` project; record a desktop and a phone video of the full journey; check reduced motion screenshot.
- [ ] **Step 3: Commit and push** `docs(landing): el profe, walkthrough and finale`.
