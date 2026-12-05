# Landing: el profe v2 + urgent fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the walking pixel tutor with the gold koi that inflates into a balloon head and types short lines with no box. Keep the koi off the content. Add one remembered pause switch. Make the hero cheap on phones.

**Architecture:** Everything stays inside `frontend/public/landing.html`: inline CSS, the hero script (line ~750), the story script (~894) and the pond script (~1003). The new profe replaces the code between `// ---------- El profe` and `// ---------- Fast-scroll offer`, and reuses `fishCells`, `pair`, `drawParts` and `drawCells`. The pause switch is a tiny new script placed before the hero script. It owns `<html data-motion>` and dispatches a `studere:motion` event, and each animated script listens for it.

**Tech Stack:** static HTML/CSS/JS with no libraries; Playwright (`landing` project).

**Spec:** `docs/superpowers/specs/2026-12-04-landing-profe-v2-design.md`

## Global Constraints

- `frontend/public/landing.html` stays a static page: inline CSS/JS, no libraries.
- Reduced motion: no pond, no profe, no finale, and the pause pill is hidden (there is nothing to pause).
- The canvas never takes clicks; the CTA "Probar 7 días gratis" is never covered or blocked.
- Copy is in Rioplatense Spanish with voseo.
- The profe is never a box: no card, border, shadow, title or buttons. The only buttons left are the tour offer's "Mostrame" / "No, gracias".
- `data-profe` values: `koi`, `inflate`, `float`, `deflate`, `finale`.
- Test run (from `frontend/`, with `python3 -m http.server 4599` serving `frontend/public`):
  ```
  PW_CHROMIUM=/opt/pw-browsers/chromium LANDING_BASE_URL=http://127.0.0.1:4599 npx playwright test --project=landing --trace off
  ```
- Every commit ends with the session trailer. No model ID goes in commits.

## Review Focus

1. **The head floating over a button or the CTA** on a narrow screen. The visitor expects the head to pick another perch. Covered by Task 3's test "head never overlaps a button".
2. **A pause that leaves something moving.** If the visitor pauses on the first screen, the hero board, the hero demo and the aquarium must all stop, not only the koi. Covered by Task 1's test, which checks the hero canvas and the demo text.
3. **A typed line cut off by an interruption.** Scrolling mid-line must remove the line cleanly, and a stale timer must never type into the next line. Covered by Task 4's test "scrolling mid-line clears it".
4. **A koi surfacing over the price.** The visitor expects a koi never to come up over a price, button or link. Covered by Task 5's test "surfacing never over a price or button".
5. **The finale while paused, or the tour while paused.** Pausing during either must end it cleanly with no frozen half-drawn word. Covered by Task 1's test "pausing ends the finale and the tour".

---

### Task 1: One pause switch for every animation, remembered

**Files:**
- Modify: `frontend/public/landing.html`: the `.pond-toggle` CSS, the `#pondToggle` markup (line ~892), a new small script before the hero script, the hero script, the story script (demo loop and aquarium), and the pond script (`sync`, `btn` listener)
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Produces:
  - `<html data-motion="paused">` when paused. The attribute is absent when running.
  - A `document` event `studere:motion` with `detail: {paused: boolean}`.
  - `localStorage['studere-motion']`, either `'paused'` or `'on'`. Migration: a stored `localStorage['studere-peces']==='off'` counts as paused once, then the old key is removed.
  - `window.__hero = {frames: number}`: hero paint count, read-only.
  - `__pond.running: boolean` added to the view.
- The button keeps `id="pondToggle"`. Its label is `"Pausar animaciones"` when running and `"Reanudar animaciones"` when paused. `aria-pressed` is `"true"` when paused. It is shown from the first screen; the `.show` gating on `heroOut` is removed.

- [ ] **Step 1: Write the failing tests**

```ts
test.describe('pause switch', () => {
  test('pausing stops the hero, the koi and is remembered', async ({ page }) => {
    await open(page);
    const btn = page.getByRole('button', { name: 'Pausar animaciones' });
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'paused');
    const f0 = await page.evaluate(() => (window as any).__hero.frames);
    const demo0 = await page.locator('#hero .hero-frame').textContent();
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => (window as any).__hero.frames)).toBe(f0);
    expect(await page.locator('#hero .hero-frame').textContent()).toBe(demo0);
    await restAfterHero(page);
    expect(await page.evaluate(() => (window as any).__pond.running)).toBe(false);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'paused');
    await expect(page.getByRole('button', { name: 'Reanudar animaciones' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('pausing ends the finale and the tour', async ({ page }) => {
    await open(page);
    await toClose(page); // the helper moves to file scope
    await expect(page.locator('html')).toHaveAttribute('data-finale', /word|whale/, { timeout: 6000 });
    await page.getByRole('button', { name: 'Pausar animaciones' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-finale', 'done');
  });
});
```

- [ ] **Step 2: Run them and confirm they fail.** Expected: FAIL, the button named "Pausar animaciones" is not found.

- [ ] **Step 3: Implement.**
  - The new script reads the stored value, applies the migration and sets `data-motion`. On a button click it toggles the value, stores it, sets `data-motion`, updates the label and `aria-pressed`, and dispatches `studere:motion`.
  - The hero script's `start()` returns early while paused and listens for the event (paused → `stop()`, resumed → `start()`). Count `__hero.frames++` in `paint()`.
  - The story script's demo `gate()` also waits while paused, and the aquarium `frame` stops while paused.
  - In the pond, `live()` also requires not paused. Remove `off`, the `studere-peces` reads and the old label text. `stop()` already calls `hooks.stop`, which ends the finale and the profe. Also end the tour on pause: call `endTour()` / `declineTour()`.
  - Hide the pill under `prefers-reduced-motion: reduce` with CSS.

- [ ] **Step 4: Run the whole `landing` project.** Expected: all pass. The earlier tests that used "Esconder los peces" are none, so nothing needs changing there.

- [ ] **Step 5: Commit:** `feat(landing): one remembered switch pauses every animation`

### Task 2: No toasts; a second gold koi at 7 bites

**Files:**
- Modify: `landing.html`: the `.pond-note` CSS (lines ~370-371), `#pondNote` (line ~893), and in the pond script `note`, `noteT`, `tell()` and `fedOne()`
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Produces:
  - `__pond.feed(n: number): void`, which calls `fedOne` n times on a random swimming non-profe koi (a test hook, like `pickFinale`).
  - `__pond.fish[i].kind` and `__pond.fish[i].gold: boolean` added to the fish view.
- At bite 7, a new koi is pushed with `kind:'ogon'`, `gold:true` and `len` 17. The `want()` count ignores it, so it never leaves. The profe stays the only other ogon.

- [ ] **Step 1: Write the failing tests:** `'feeding shows no toast and brings a gold companion'`. Rest after the hero, then `__pond.feed(12)`. Expect `page.locator('.pond-note')` to have count 0, and `fish.filter(f => f.gold).length` to be 1.
- [ ] **Step 2: Run it.** Expected: FAIL, `feed` is not a function.
- [ ] **Step 3: Implement.** Delete `tell`, `note`, `noteT`, the CSS and the markup. In `fedOne`, keep `flags.eaten++`, and at 7 push the companion.
- [ ] **Step 4: Run the whole project.** Expected: all pass, including `pickFinale order`.
- [ ] **Step 5: Commit:** `feat(landing): drop the pond toasts, a gold companion at 7 bites`

### Task 3: El profe is the gold koi that inflates into a balloon head

**Files:**
- Modify: `landing.html`: replace the pond script's profe block (`PC` … `hooks.stop`, lines ~1150-1212), the tour's `profeTo` and `tourSay`, and the finale's uses of `PROFE`/`spriteCells`/`curMap` (lines ~1352, 1368, 1412-1422)
- Test: `frontend/e2e/landing.spec.ts`. Replace `profe stands up when you stop` and `profe swims when you scroll`.

**Interfaces:**
- Produces, in the pond script's scope:
  - The head sprite, `HEAD` (13×14) with `HC` colors `{k:'#1F1A15', b:'#B8741F', y:'#EFC75F', d:'#8A590B'}`. Rows 10-13 are the koi tail hanging as the string. The exact map is the approved "Cabeza B":
    ```
    '...kkkkkkk...','kkkkkkkkkkkkk','...kkkkkkky..','..byyyyyyyb..','.byyyyyyyyyb.','.yykyyyykyyy.','.yyyyyyyyyyy.',
    '.byyydddyyyb.','..byyyyyyyb..','...bbyyybb...','......k......','.....k.......','......k......','.......k.....'
    ```
  - `headCells(x: number, y: number, tilt: number): Cell[]`. `tilt` is in radians. Rows shift sideways by `round(tilt*row)` cells (pixel lean, no rotation). The string rows sway with `sin(t)`.
  - `inflate(el: Element|null, line: string): void`. It only runs when `P.mode==='koi'`. It morphs `fishCells(prof)` → `headCells` at the koi's spot in 0.6 s (`P.mode='inflate'`). Then it sets `float`, toward `perch(el)`.
  - `deflate(): void`. It morphs `headCells` → `fishCells` at the head's current spot in 0.35 s (`'deflate'`). Then the koi swims on from there, heading in the scroll direction.
  - `perch(el: Element|null): {x: number, y: number}`. On wide screens (`W>=1360` with a gutter of at least 1.2× the head width) it is the gutter beside `el`, at its middle. Otherwise it tries, in order, the top-right just outside `el`, the bottom-right of the viewport and the bottom-left of the viewport, clamped to `[80, H-headH-16]`. It takes the first candidate whose head rect does not intersect any visible `a.btn, button, .btn` rect.
  - `P = {mode, x, y, vx, vy, tilt, tx, ty, spot, seen:{}, busy, hold, onArrive}`.
  - `profeView()` returns `{x, y, w, h, mode}`, where w and h are the head size in px (koi mode uses the koi position and w=h=0).
- Movement:
  - **Float:** a damped spring toward `(tx,ty)` with stiffness 18 and damping 7. Bob `y += sin(t*2.2)*3`. `tilt = clamp(vx/600, -.25, .25)`.
  - **Cursor drift:** if the mouse is within 110 px of the head centre, add an offset away from the mouse, up to 60 px.
  - **Swim along while scrolling:** `prof.goal` is `{x: current x, y: H*(sv>0 ? .7 : .3)}` with speed 1.4, so he stays on screen.
  - **Inflate trigger:** inflate 900 ms after the last scroll, as before. On arrival, call `P.onArrive` once.

- [ ] **Step 1: Write the failing tests**

```ts
test('profe inflates where he is and floats when you stop', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 2500 });
  expect(await page.locator('.profe-say').count()).toBe(0);
});

test('profe deflates where the head is when you scroll', async ({ page }) => {
  await open(page);
  await restAfterHero(page);
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 2500 });
  await page.waitForTimeout(1500);
  const head = await page.evaluate(() => (window as any).__pond.profe);
  await page.mouse.wheel(0, 150);
  await expect(page.locator('html')).toHaveAttribute('data-profe', /deflate|koi/, { timeout: 500 });
  await expect(page.locator('html')).toHaveAttribute('data-profe', 'koi', { timeout: 1000 });
  const koi = await page.evaluate(() => (window as any).__pond.profe);
  expect(Math.hypot(koi.x - (head.x + head.w / 2), koi.y - (head.y + head.h / 2))).toBeLessThan(160);
});

test('head never overlaps a button', async ({ page }) => {
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await open(page);
    for (const sel of ['#precio .plan', 'section.close']) {
      await page.evaluate((s) => { const el = document.querySelector(s)!; scrollTo({ top: scrollY + el.getBoundingClientRect().top - 100, behavior: 'instant' }); }, sel);
      await expect(page.locator('html')).toHaveAttribute('data-profe', 'float', { timeout: 3000 });
      await page.waitForTimeout(1500);
      const bad = await page.evaluate(() => {
        const p = (window as any).__pond.profe;
        return [...document.querySelectorAll('a.btn, button, .btn')].some((b) => {
          const r = b.getBoundingClientRect();
          return r.width && r.bottom > 0 && r.top < innerHeight && p.x < r.right && p.x + p.w > r.left && p.y < r.bottom && p.y + p.h > r.top;
        });
      });
      expect(bad).toBe(false);
    }
  }
});
```

  The finale scroll for `section.close` may start the finale (mode `finale`). Ruling for the executor: for the `section.close` case, set `sessionStorage['studere-final']='whale'` before `open`, so the finale is already done.

- [ ] **Step 2: Run them.** Expected: FAIL, `data-profe` is `tutor`, not `float`.
- [ ] **Step 3: Implement the interfaces above.**
  - Delete `PC`, `HEAD` (the old one), `LEGS`, `BODY`, `PROFE`, `PW/PH`, `spriteCells`, `curMap`, `place`, `assemble`, `disassemble` and the `.profe-say` CSS/element.
  - `profeTo(el)` now resolves on float arrival at `perch(el)`.
  - Finale: where the old sprite was drawn (riding the whale, hiding from the sharks), draw `headCells` at the same anchor. In `startFinale`, take the source cells from `headCells` when not in koi mode. In `finish`, inflate at `fin.word.letters[0].cx` instead of standing up.
  - Until Task 4 lands, lines go nowhere: `say(line)` is a stub. The tour offer temporarily keeps a minimal `#profeOffer` holder for its two buttons; Task 4 restyles it.
- [ ] **Step 4: Run the whole project.** Expected: all pass, the walkthrough and finale tests included.
- [ ] **Step 5: Commit:** `feat(landing): el profe inflates from the gold koi into a balloon head`

### Task 4: Typewriter line, no box, no Salir

**Files:**
- Modify: `landing.html`: new `.profe-line` CSS; in the pond script `say()`, `tourSay`, `offerTour` and `declineTour`; the `data-spot-say` copy (each ≤ 70 characters); and the `data-dark` attribute on `#hero`, `#acuario` and `section.close`
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: `P`, `perch`, `profeView` and `inflate` (Task 3).
- Produces:
  - `say(text: string, opts?: {buttons?: [label: string, fn: () => void, cls?: string][]}): void`, plus `unsay(): void`.
  - The element is `<p class="profe-line">`, holding `<span aria-hidden="true" class="typed">` (the letters, typed) and `<span class="sr-only" role="status">` (the full line, set once).
- Line rules:
  - Space Mono at 14px, no background, border or shadow, max-width 240px.
  - Placed beside the head on the side facing the page centre, top-aligned with the head.
  - Laid out first: the full text goes in with `visibility:hidden` letters, and they are revealed one by one, so words never jump lines.
  - Timing: 35 ms per character, 300 ms extra after `.`, `?` and `!`, and 120 ms extra after `,`.
  - Color: `var(--ink)` on light; `var(--sheet)` when the line's centre is inside a `[data-dark]` section.
  - It stays 1.5 s + 60 ms per character after the last letter, then fades out over 0.3 s.
  - A click or tap on the line completes it at once.
  - Shown once per spot (`P.seen`).
  - Every scroll that deflates also calls `unsay()`, which cancels the typing timer through a token.
- Tour:
  - `tourSay` = `say(text)`: no Salir, no progress bar.
  - The offer = `say('¿Vas rápido? Te muestro lo importante en 20 segundos.', {buttons: [['Mostrame', startTour, 'go'], ['No, gracias', declineTour]]})`. The buttons are plain underlined text buttons and keep focus on "Mostrame".

- [ ] **Step 1: Write the failing tests:**
  - **`'the line types itself and completes on click'`:** after `float`, `.profe-line .typed` becomes visible. Clicking it at once makes the revealed text equal the `.sr-only` text. Read the revealed text as the letters without `visibility:hidden`: in the test, run `[...el.querySelectorAll('.typed i')].filter(i => getComputedStyle(i).visibility === 'visible').map(i => i.textContent).join('')`. The letters are `<i>` elements.
  - **`'no Salir button in the tour'`:** fast scroll, click Mostrame, wait for `data-tour=on`. Then `getByRole('button', {name: 'Salir'})` has count 0, and `.profe-line` is visible.
  - **`'scrolling mid-line clears it'`:** after float, while the line is typing, wheel 150. `.profe-line` is hidden within 400 ms, and after 1 s the same element has not gained letters.
- [ ] **Step 2: Run them.** Expected: FAIL, `.profe-line` is not found.
- [ ] **Step 3: Implement the interfaces above.** Trim any `data-spot-say` longer than 70 characters (keep the meaning, keep the voseo).
- [ ] **Step 4: Run the whole project.** Expected: all pass. The `fast scroll offers the tour` focus assertion still holds.
- [ ] **Step 5: Commit:** `feat(landing): el profe types short lines with no box and no Salir`

### Task 5: Koi swim under the cards and text, surface now and then, leave a wake

**Files:**
- Modify: `landing.html`: in the pond script, `paint()`, a new rect cache, a surfacing state and a wake list
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Produces:
  - `clipRects(): DOMRect[]`. It holds the cached viewport rects of `.frame, .deck, .panel, .plan, .faq details, h1, h2, h3, h4, p, li, .price, a, button, .btn, input` that intersect the viewport and are not inside `#hero` (the hero canvas is already dark, so koi never swim there). They are recomputed on `scroll` (rAF-throttled) and `resize`, never inside `paint`.
  - `paint()` skips every koi cell whose centre lies in a clip rect, unless that cell belongs to the surfacing koi's front 40% and its rect is a `.frame`/`.deck`/`.panel`/`.plan` card (the card, not text inside it).
  - Surfacing: `surf = {fish, until}`. At most one, at most every 8 s, only while that koi's head is within 1 cell of a card edge, and never if the card contains `document.querySelector(':hover')`. It lasts 1.2 s, with a ring at the start and at the end. The surfacing cells themselves still skip `a, button, .btn, .price` rects.
  - Wake: `wake: {x, y, a, life}[]`. Every 0.12 s each swimming koi pushes a V (two 3-cell lines at ±0.5 rad behind the tail). With a dart, flee or a turn above 2 rad/s, it pushes every 0.06 s. `life` is 0.6 s, alpha = life/0.6×0.35, color `#8A590B`, and the wake is clipped like the koi.
  - Test hooks on `__pond`:
    - `put(i: number, x: number, y: number, a: number): void`, which moves koi i and resets its trail along heading `a`;
    - `freeze: boolean`, which stops `step` from moving the fish when true;
    - `noSurface: boolean`;
    - `wake: number`, the length of the wake list.

- [ ] **Step 1: Write the failing tests:**
  - **`'koi are not drawn over the plan card'`:** scroll so that `#precio .plan` is centred and rest. Set `__pond.freeze=true` and `__pond.noSurface=true`. Call `__pond.put(1, cx, cy, 0)` at the card centre and wait 2 frames. Then `#pond`'s `getImageData` over the card rect (times dpr) has every alpha equal to 0.
  - **`'surfacing never over a price or button'`:** same setup with `noSurface=false`. Force surfacing through `__pond.surface(1)` (another test hook: `surface(i: number): void` starts a surfacing now). Then the alpha inside `#precio .price` and the plan's `.btn` rects stays 0 for 1.2 s, sampled every 100 ms.
  - **`'koi leave a wake'`:** after the hero, `__pond.wake` > 0 within 500 ms.
- [ ] **Step 2: Run them.** Expected: FAIL, `put` is not a function.
- [ ] **Step 3: Implement the interfaces above.**
- [ ] **Step 4: Run the whole project.** Expected: all pass. `koi do not jump back on scroll` still passes.
- [ ] **Step 5: Commit:** `feat(landing): koi swim under the cards and text, surface now and then, leave a wake`

### Task 6: The hero is cheap on phones

**Files:**
- Modify: `landing.html`: the hero script (`measure`, `paint`, `frame`) and the hero CSS (new `.field-veil`)
- Test: `frontend/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: `window.__hero.frames` (Task 1).
- Produces:
  - `<div class="field-veil" aria-hidden="true">` right after `#field`. It holds the same radial gradient as the old mask, as CSS: an ellipse centred on `.hero-copy`, with radii `78%` × `66%` of the copy box. Its stops are `rgba(26,23,20,.94)` at 0, `.82` at 70% and `0` at 100%. It is positioned by `measure()` through the custom properties `--vx`, `--vy`, `--vrx` and `--vry`.
  - `paint()` no longer builds or draws `mask`.
  - Idle: if there is no pointer or touch input on the hero for 2 s, `frame` paints every other rAF tick (about 30 fps). Any input restores every tick.
  - Phones (`W<700`): `dpr = Math.min(devicePixelRatio||1, 1.5)`.

- [ ] **Step 1: Write the failing tests:**
  - **`'hero idles at about 30 fps'`:** open, keep the mouse off the hero, and wait 2.5 s. Over 1 s, the `__hero.frames` delta is between 20 and 40.
  - **`'hero draws no mask and uses a veil'`:** `.field-veil` is visible inside `#hero`.
  - **`'phone hero canvas is smaller'`:** with the iPhone 13 device (dpr 3), `#field.width <= innerWidth * 1.5 + 1`.
- [ ] **Step 2: Run them.** Expected: FAIL, the fps delta is about 60 and `.field-veil` is missing.
- [ ] **Step 3: Implement the interfaces above.** Compare a desktop screenshot of the hero before and after by eye, and save both to the scratchpad.
- [ ] **Step 4: Run the whole project.** Expected: all pass.
- [ ] **Step 5: Commit:** `perf(landing): hero veil in CSS, 30 fps when idle, smaller canvas on phones`

### Task 7: Docs and videos

**Files:**
- Modify: `frontend/docs/LANDING.md` (the profe, pause, clipping and hero perf sections) and `CHANGELOG.md` (an Unreleased entry)

- [ ] **Step 1: Update the docs to the new behavior.** Remove every mention of "Salir", the toasts, the walking tutor and "Esconder los peces".
- [ ] **Step 2: Run the whole project.** Expected: all pass.
- [ ] **Step 3: Record a desktop video and a phone video into the scratchpad.** Do not commit them.
- [ ] **Step 4: Commit:** `docs(landing): el profe v2, the pause switch, koi under the cards`
