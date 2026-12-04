# Studere landing audit: concrete fixes for look and performance

Audited file: `frontend/public/landing.html` (read-only). Audit date: 2026-12-04.

**How the audit was run.** A static server (`python3 -m http.server 4610`) served the page. Playwright 1.63 with headless Chromium ran at 1440×900 and with the iPhone 13 device profile (390×844, DPR 3). A third run used reduced motion. Each run took viewport screenshots while scrolling, recorded PerformanceObserver data (LCP, CLS, long tasks, event timing and LoAF), ran axe-core 4.x (from the repo's `node_modules`), checked target sizes, and computed WCAG contrast ratios from the CSS tokens. A further mobile run used 4× CPU throttling and a slow network.

**Evidence files.** Screenshots and raw data are in `/tmp/claude-0/-home-user/36ef6ec7-393d-5435-a600-4e0ba728f1b7/scratchpad/audit/`:
- Desktop: `desktop-fold.png`, `desktop-s00…s10.png`
- iPhone 13: `iphone13-fold.png`, `iphone13-s00…s14.png`
- Raw metrics: `audit.json`

Scripts are in `/tmp/claude-0/-home-user/36ef6ec7-393d-5435-a600-4e0ba728f1b7/scratchpad/scripts/` (`audit.js`, `perf.js`, `perf2.js`). The scratchpad is temporary, so copy the screenshots elsewhere if you want to keep them.

**Network limit.** web.dev and w3.org could not be fetched directly: the session's network blocks them. Claims attributed to them below come from search-result summaries of those pages. Each one links to the canonical URL.

## Prioritized fix list (summary)

| # | Priority | Fix | Evidence |
|---|---|---|---|
| 1 | P0 | Stop the koi (`.pond`, z-index 40) and the profe from drawing over text and the price. Put the canvas under the content, or have the fish avoid text boxes. | `desktop-s08.png`: fish over "Un solo plan" and "USD 12". `iphone13-s04.png`: fish over the flashcard hint. `iphone13-s08.png`: fish over "Hecho en Uruguay". |
| 2 | P0 | Add one visible "Pausar animaciones" control covering the hero board, the hero demo loop, the aquarium words and the koi. Today only the OS reduced-motion setting stops them, which falls short of WCAG 2.2.2 (Level A). | `.field` canvas, `.demo` loop, `.aqua-words`. Only the koi have a toggle (`.pond-toggle`). |
| 3 | P0 | Cut the hero's main-thread and raster cost on phones, which is an INP risk. Options: a CSS dim overlay instead of the per-frame mask `drawImage`, a lower frame rate when idle, OffscreenCanvas in a worker, and a smaller canvas on phones. | Throttled iPhone run: taps in the hero had 330–544 ms input delay, 132 long tasks in about 5 s, a 308 ms boot task, and the hero viewport rendering at about 12 fps. Other sections ran at about 57 fps. |
| 4 | P1 | On phones, show the product frame (the proof) before the deck toy, or make the deck smaller. | `iphone13-fold.png`: the deck fills the bottom of the first screen. `.hero .frame` starts at y=707 of 844 and is not visible. |
| 5 | P1 | Lower how much the hero background text competes with the H1 and lede, especially on phones. | `iphone13-fold.png`: drifting transcript words show between the lines of the lede and the fine print. |
| 6 | P1 | Stop drifting words from colliding with each other and with the aquarium copy. Keep `.aw` out of the copy box. | `desktop-s06.png`: "el minuto exacto" overlaps "Revolución Francesa". `desktop-s08.png`: drifting words under "Hecho en Uruguay". |
| 7 | P1 | Shorten the pinned story. The materials pin (400vh = 3,600 px) and the aquarium (300vh = 2,700 px) take 63% of the 10,107 px desktop page. | `audit.json` section heights. With reduced motion the page is 5,595 px. |
| 8 | P1 | Add social proof and a real demo: a short screen recording, two or three named student quotes, or a count of students or classes. | No testimonial, logo, rating or video anywhere on the page. |
| 9 | P2 | Make the selected tab visibly different from the others. The fills `--cited` and `--sheet-2` have a contrast ratio of 1.01:1. Strengthen the ghost-button borders (1.53:1 on paper, 2.43:1 on the hero). | `.tab[aria-selected=true]`, `.btn-ghost`. |
| 10 | P2 | Make the hero deck usable from the keyboard, or mark it as decorative. The highlighter only responds to a pointer. The empty `#deckCard` takes focus and does nothing. | `hero.addEventListener('pointermove'…)`, `#deckCard.deck-empty`. |
| 11 | P2 | Fix the heading order: `h4` comes right after `h2` in the summary panel. This is axe's only violation. | `.summary h4`. |
| 12 | P2 | Preload or shrink the fonts. The Fraunces italic used in the H1 (`.hl`) is not preloaded, and a tiny text shift was seen at load. Fonts total about 225 KB, which is more than the HTML. | Request log in `audit.json`, CLS source `#text`. |
| 13 | P3 | Add `content-visibility:auto` and `contain-intrinsic-size` to sections well below the fold that are not pinned (FAQ, price, footer). Update LANDING.md, which says the page has "about 7 KB of plain JS"; it actually has about 64 KB. | Script blocks measured at 12.4 KB, 9.0 KB and 42.5 KB. |

## What visual, typographic and layout problems does the page have at desktop and phone widths?

### Takeaway
The underlying typography system is good: Fraunces with Public Sans, an 18 px body size, measures of 33–40 em, `text-wrap:balance`, and a single highlighter ornament. The main visual problems come from the decorative layers, not the type. The koi, the drifting hero transcript and the aquarium words draw over real content, including the price. The pinned sections also make the page about 11 desktop screens long, with large empty panel areas.

### Cited Findings
- Observed: the pond canvas is `position:fixed; z-index:40` above all content (`.pond{…z-index:40;pointer-events:none}`). In screenshots the fish cover:
  - the pricing heading and amount (`desktop-s08.png`, `.plan h2` and `.amount`);
  - the flashcard hint `#cardHint` (`iphone13-s04.png`);
  - the aquarium footnote `.aqua-foot` (`iphone13-s08.png`, where "Uruguay … cualquier" is unreadable).
  Pixel art drawn over body text works against basic legibility. Butterick's rule set treats readability of body text as the first priority: [Practical Typography, summary of key rules](https://practicaltypography.com/summary-of-key-rules.html).
- Observed: in the aquarium, drifting `.aw` words overlap each other ("el minuto exacto" on top of "Revolución Francesa") and sit behind the centered copy (`desktop-s06.png`, `desktop-s08.png`). At the center of the mask, the words are still drawn at 12% opacity (`mask-image: radial-gradient(… rgba(0,0,0,.12) …)`).
- Observed: on the hero, the dim mask is an ellipse sized from `.hero-copy`. On a phone the copy fills the width, so the ellipse fades out exactly where the text runs. As a result, transcript words show between the lede lines and behind the fine print (`iphone13-fold.png`).
- Observed: section heights on desktop are hero 832, materials 3,600 (pinned 400vh), stude 561, aquarium 2,700 (pinned 300vh), price 857, FAQ 803 and close 466 px, for a total of 10,107 px. With reduced motion the total is 5,595 px, so pinning adds about 4,500 px of scroll.
- Observed: in the pinned materials stage, the flashcard panel leaves about 100–140 px of empty frame under the hint (`desktop-s02.png`, `.pinned .panel{min-height:390px}`), and the step label "2 de 4 · seguí bajando" is small grey 13 px text.
- NN/g's testing found that scrolljacking threatens user control, discoverability, efficiency and task success. The worst cases were pages that changed scroll rate while also asking people to read. [NN/g, Scrolljacking 101](https://www.nngroup.com/articles/scrolljacking-101/)
- Line length: aim for 45–90 characters including spaces. [Butterick, Line length](https://practicaltypography.com/line-length.html)
  - Observed values: the hero lede is 33em at 19 px (about 60–65 characters per line), FAQ answers are 40em, and the summary is 38em. All are within range.
  - The centered aquarium statements (`max-width:20em`, at up to 58 px) are fine as display text.
- Observed: the mobile nav button "Probar gratis" is 111×38 px. The hero CTA is full width and ends at y=441 on a 390×844 screen, which meets LANDING.md's rule that it end above 700 px.
- Observed inconsistency: the Stude conversation figure reuses `class="frame hero-frame"` outside the hero. This is harmless, but it is confusing naming.

### Inferences
- **Fix 1 (koi):** move the pond canvas below the content (for example, z-index:0 on a fixed layer behind `main`, with sections given transparent or paper backgrounds). Alternatively, each frame, read the boxes of `h1, h2, p, .plan, .btn, .frame` and steer the fish away from them, much as `data-spot` targets are already read. The price and CTA areas should never have a fish over them.
- **Fix 5 (hero text):** on viewports under 700 px, lower the base alpha of the drifting text, for example `rgba(242,230,212,.13)` to about `.07`, with key terms at `.36` to about `.2`. Alternatively, draw a solid dim panel behind `.hero-copy` instead of the ellipse.
- **Fix 6 (aquarium words):** spawn the words only outside an exclusion rectangle around `.aqua-copy`, and test new words against existing ones for overlap.
- **Fix 7 (page length):** reduce the materials pin from 400vh to about 250vh (one shorter screen per tab), and the aquarium from 300vh to about 200vh. Alternatively, keep the pin only on wide screens. This is not scrolljacking in NN/g's strict sense, because scrolling maps 1:1 through `position:sticky`, but the length cost is the same.

### Gaps
- No real-device check (iOS Safari font rendering, notch areas) was possible. All screenshots come from headless Chromium device emulation.

## Accessibility: contrast, focus, keyboard, reduced motion, aria on animated and canvas content, touch targets

### Takeaway
Text contrast passes everywhere tested, and axe found only one minor violation (heading order). Reduced motion is handled carefully. The real gaps are these:
- There is no on-page way to pause the continuous animations, as required by WCAG 2.2.2 (Level A). Relying on the OS reduced-motion setting does not satisfy it.
- The hero flashcard game works only with a pointer.
- The selected state of the material tabs is nearly invisible.

### Cited Findings
- **2.2.2 Pause, Stop, Hide (Level A).** Moving or scrolling content that starts automatically, lasts more than 5 s and is shown alongside other content must have a way to pause, stop or hide it. A pause that only lasts while the element has focus does not count. A single control for all moving elements is the recommended practice. [W3C, Understanding SC 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide)
  - Observed: the hero canvas drift (`#field`), the hero demo loop (`.demo`), the aquarium `.aw` words and the koi all run indefinitely.
  - Only the koi have a user control (`.pond-toggle`, "Esconder los peces"). The others stop only with `prefers-reduced-motion`.
- **2.5.8 Target Size (Minimum), Level AA.** Targets must be at least 24×24 CSS px. Inline targets in sentences are exempt, and there is a spacing exception. The AAA criterion 2.5.5 asks for 44×44 px. [W3C, Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum); [Smashing Magazine 2024](https://smashingmagazine.com/2024/07/getting-bottom-minimum-wcag-conformant-interactive-element-size/)
  - Observed on iPhone 13: every control is at least 24 px tall except the footer wordmark (72×20), which passes through the spacing exception. Controls under 44 px tall include the nav "Probar gratis" (38), the `.cite` chip (28) and the pond toggle (31). These pass AA but not the 44 px AAA comfort target.
  - Observed on desktop: inline links of 16–22 px ("política de privacidad", "Iniciá sesión") are exempt as inline text.
- **2.4.11 Focus Not Obscured (Minimum), Level AA.** A focused item must not be entirely hidden by author content such as sticky headers. Failure technique F110 covers sticky headers and footers. [W3C, Understanding 2.4.11](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html); [F110](https://www.w3.org/WAI/WCAG22/Techniques/failures/F110.html)
  - Observed: the page sets `scroll-padding-top:80px` for the 68 px sticky nav, which is good.
  - Risk: the fixed `.profe-say` bubble (z-index 46) and the `.pond-toggle` pill at the bottom right could cover a focused element near the bottom of the viewport. This was not tested exhaustively.
- **Contrast, computed from the CSS tokens (WCAG formula).** Normal text needs 4.5:1 and UI components need 3:1, per the W3C Understanding pages linked above.

  Text (all pass AA):

  | Element | Ratio |
  |---|---|
  | `--ink-soft` on paper | 5.11 |
  | `--ink-soft` on `--cited` | 4.85 |
  | Hero `.fine` (#A89B8C on #1A1714) | 6.57 |
  | Hero lede | 9.75 |
  | `.aqua-foot` | 7.62 |
  | Amber on amber-soft | 5.27 |
  | `.r-again` | 4.90 |
  | Close-band text on its highlighter | 6.42 |

  Non-text:

  | Element | Ratio | Note |
  |---|---|---|
  | Selected vs unselected tab fill (`#F6E9C4` vs `#EFE8DC`) | 1.01 | State is carried only by `aria-selected` plus the moving pin bar. |
  | `.btn-ghost` border on paper (`--rule-strong`) | 1.53 | Label text still identifies the button. |
  | `.btn-ghost` border on the hero | 2.43 | Label text still identifies the button. |
  | `.opt` border | 1.34 | Label text still identifies the button. |
  | Focus ring `#9A6B10` on paper | 4.09 | Passes 3:1. |
  | Focus ring `#9A6B10` on the hero | 3.81 | Passes 3:1. |
  | Aquarium words at 22% opacity | 1.87 | Decorative and `aria-hidden`, so not a violation, but they read as noise. |

- **axe-core.** The only violation at both widths and with reduced motion was `heading-order` (moderate): `.summary h4` directly follows `h2#mat-title`.
- **Keyboard.** Observed: the hero highlighter is driven only by `pointermove` and `pointerdown` on `.hero`, so keyboard and screen-reader users cannot collect terms. `#deckCard` (`aria-label="Tu mazo de flashcards"`) can be focused, but it does nothing until a term is collected.
  - The tablist has arrow-key handling (line 767), and the walkthrough handles Esc and returns focus. Both are good.
  - The "mate" easter egg listens for typed letters globally. It only shows a visual, so it does not interfere with input.
- **Done well (observed):**
  - Skip link.
  - `aria-hidden` on both canvases.
  - The SVG mind map has `role="img"` with a label.
  - A single static description for screen readers in place of the looping demo.
  - Live regions on the deck, the quiz feedback and the toasts.
  - Reduced motion removes the pond, the pinning, the rise-ins and the typing effects.

### Inferences
- **Fix 2 (pause control):** extend the existing pill into an "Animaciones: pausar / reanudar" control. It would stop the hero drift, the demo loop, the aquarium drift and the koi, and would be remembered in `localStorage` the way `studere-peces` already is. Show it from page load, not only once the hero is out of view, because the hero board is the first thing that moves.
- **Fix 9 (selected tab):** give the selected tab ink text on `--marker`, or an inset border or underline that reaches at least 3:1 against `--sheet`.
- **Fix 10 (deck keyboard):** either set `tabindex="-1"` and `aria-hidden` on the empty deck (it is decorative), or let Enter and Space on the deck "collect next term" so the game has a keyboard path.
- **Fix 11 (headings):** change `.summary h4` and `.panel h4` to `h3`. The CSS already styles them by class.

### Gaps
- Screen-reader output (VoiceOver or NVDA) was not tested. The `aria-live="polite"` on `.deck-meta` may announce every term collected while someone is just moving the mouse, which could be chatty. This needs a check with real assistive technology.
- Focus visibility was checked by reading the CSS (`:focus-visible` 2 px ring, offset 3), not by tabbing through every control.

## Performance: inline JS and CSS weight, font loading, canvas cost, LCP/CLS/INP risks

### Takeaway
Loading is fast:
- LCP is the H1 or lede at 124–396 ms locally and 752 ms on throttled mobile.
- CLS is about 0.0006.
- There are no third-party requests.

The risk is responsiveness. On a throttled phone, the hero's continuous canvas work produced back-to-back long tasks, and taps waited 330–544 ms before their handlers ran. That is at or past web.dev's "poor" INP threshold of 500 ms. The remedy is to make the hero board cheaper or move it off the main thread.

### Cited Findings
- INP is good at 200 ms or less and poor above 500 ms, assessed at the 75th percentile and segmented by mobile and desktop. Input delay is the first part of an interaction and grows when the main thread is busy. [web.dev, INP](https://web.dev/articles/inp); [web.dev, Optimize INP](https://web.dev/articles/optimize-inp)
- **Observed, iPhone 13 profile with 4× CPU throttle and a slow network** (`perf.js`):
  - FCP and LCP were 752 ms.
  - There were 132 long tasks in the first few seconds, typically 77–108 ms each, plus a 308 ms task around boot, which is likely `measure()` building one offscreen canvas per row at DPR 2.
  - Total blocking time above 50 ms was about 5.7 s.
  - Taps on hero elements showed an input delay of 330–544 ms.
  - Frame rate was about 12 fps in the hero viewport, 38 fps in the aquarium, and 57 fps at the FAQ with the pond running (`perf2.js`).
  - The hero also measured about 12 fps with reduced motion. That points to raster or compositing cost (a 780×2,526 device-px canvas plus a full-hero radial-gradient dot grid), not only JavaScript.
  - Caveat: headless Chromium rasterizes in software, so absolute numbers are pessimistic. They need confirming with a DevTools Performance trace on a real mid-range Android phone.
- **Observed in the code (lines 779–858):** every frame does all of the following:
  - clears the whole canvas;
  - redraws each row's wide offscreen canvas, sometimes several times per row;
  - allocates closures (`each(row, fn)`) for every word;
  - composites a full-hero gradient `mask` canvas with `drawImage`, at CSS-pixel size scaled up.
  The loop runs at the display rate even when nothing is being touched. It stops when the hero is off screen and when the tab is hidden (good).
- Moving canvas work to a worker with `transferControlToOffscreen()` keeps the animation independent of a busy main thread. The reverse also holds: a busy animation no longer blocks input. Supported in Edge 79+, Firefox 105+ and Safari 16.4+. [web.dev, OffscreenCanvas](https://web.dev/articles/offscreen-canvas)
- The Long Animation Frames API (Chrome 123+) attributes slow frames to scripts and is the recommended tool for diagnosing INP and jank. [Chrome for Developers, LoAF](https://developer.chrome.com/docs/web-platform/long-animation-frames); [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Performance_API/Long_animation_frame_timing)
- **Fonts:**
  - Font swapping causes layout shift when the fallback and web-font metrics differ. web.dev recommends preloading critical fonts, `font-display: swap` or `optional`, WOFF2 and subsetting. Preload ignores `unicode-range`. [web.dev, Font best practices](https://web.dev/articles/font-best-practices); [web.dev Learn, Optimize web fonts](https://web.dev/learn/performance/optimize-web-fonts)
  - Observed: 6 font files load on first view: Public Sans 26.8 KB, Fraunces normal 67.3 KB, Fraunces italic 81.5 KB and two Space Mono files of about 16.5 KB each. That is about 225 KB in total, against 36.7 KB gzip for the whole HTML.
  - Only Fraunces normal and Public Sans are preloaded. The italic used in the H1 highlight ("los apuntes") is not, and the only layout shift seen at load was a text node in the hero (0.00036).
  - Space Mono loads at first paint only because of the hero frame and canvas minute stamps.
- **Page weight (observed):**
  - `landing.html` is 117.7 KB raw and 36.7 KB gzip.
  - The inline CSS is about 30 KB.
  - Inline JS comes to about 64 KB unminified (12.4 + 9.0 + 42.5 KB), all parsed on first load even though the pond, profe, walkthrough and finale code (42.5 KB) only runs once the hero is out of view.
  - LANDING.md says "about 7 KB of plain JS", which is out of date.
- `content-visibility:auto` with `contain-intrinsic-size` skips rendering of off-screen sections. web.dev's demo measured a 7× rendering gain. Chrome's guidance says to always pair the two and not to use them on content in the first viewport. [web.dev, content-visibility](https://web.dev/articles/content-visibility); [web.dev Baseline post](https://web.dev/blog/css-content-visibility-baseline); [Chrome, Defer rendering heavy content](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/defer-rendering-heavy-content)

### Inferences (concrete fixes, in order of payoff)
1. **Hero mask:** replace the per-frame `cx.drawImage(mask…)` with a static CSS overlay, a `radial-gradient` on a `::before` above the canvas. This removes one full-surface composite per frame.
2. **Hero frame rate:** when there has been no pointer input for about 2 s, update the drift at 30 fps or slower, since it moves at only 7–14 px/s. Run at full rate only while the highlighter is active.
3. **Phone canvas size:** on phones, cap the canvas DPR at 1.5 and size the canvas to the visible part of the hero, not its full 1,263 px height. Alternatively, start the board only after the first user input.
4. **Hero code allocations:** build each row's drawing positions once instead of allocating closures per word per frame. Cache `ctx.font` changes.
5. **OffscreenCanvas worker:** move the hero board into a worker using OffscreenCanvas, with pointer coordinates sent by `postMessage`. Use a same-file Blob worker to keep the "no third-party, one file" rule.
6. **Pond and finale script:** defer parsing the 42.5 KB block, for example with `type="module"` or by injecting the script when the hero first leaves the viewport.
7. **Fonts:**
   - Preload the latin `Fraunces-italic-latin-1.woff2` because it is in the H1, or set `size-adjust` metric overrides on a Georgia fallback.
   - Subset Fraunces to the glyphs Spanish needs. That last step is an inference; web.dev's font guidance recommends subsetting in general.
   - Consider using the system mono font for the hero minute stamps so Space Mono loads later.
8. **`content-visibility`:** add `content-visibility:auto; contain-intrinsic-size:auto 900px` to `#preguntas`, `#precio` and `footer`. Do not add it to pinned sections, or to elements the profe or IntersectionObservers measure, without testing.

### Gaps
- No Lighthouse was available offline, and Lighthouse was not installed. No field data (CrUX) exists for `studere.vercel.app` as far as this audit could check.
- The throttled-CPU results come from headless software rendering and must be confirmed on a real device.

## Conversion clarity: is the value obvious in 5 seconds, is the CTA consistent, is pricing clear, and what is missing?

### Takeaway
The value proposition is strong and specific:
- The H1 is "Grabá la clase. Nosotros hacemos los apuntes."
- The lede lists the outputs and the minute citation.
- The primary CTA is "Probar 7 días gratis", with "Sin tarjeta… USD 12" directly under it.
- Pricing is a single, clear plan.

What is missing is any trust evidence beyond the product mock: no testimonials, no user counts, no real demo video. On phones, the first screen spends its space on the deck toy rather than on the product proof.

### Cited Findings
- **"5-second test" claims:** a widely repeated rule of thumb is that visitors decide within about 5 seconds. The figure attributed to NN/g is that users often leave in 10–20 seconds unless there is a clear value proposition, quoted secondhand by [DigitalMarketer](https://www.digitalmarketer.com/blog/7-second-test-converting-homepage/). No primary NN/g page was retrieved, so treat this as a heuristic rather than a measured threshold.
- **Social proof:** practitioner sources recommend putting testimonials next to sign-up buttons and pricing, with real names and details, and warn that a lot of generic social proof can backfire. [LogRocket, social proof examples](https://blog.logrocket.com/ux-design/19-social-proof-examples/); [Smashing Magazine, too much social proof](https://smashingmagazine.com/2019/09/too-much-social-proof). These are secondary sources; no NN/g or Baymard primary source was retrieved.
- **Observed CTA labels:** "Probar gratis" in the nav, "Probar 7 días gratis" in the hero, the plan and the close band, the ghost "Ver qué te arma" in the hero, and "Iniciar sesión" or "Iniciá sesión". All point to `/sign-up` or `/sign-in`. The wording is consistent enough; the nav label is a shorter form of the same promise.
- **Observed pricing:**
  - "USD 12 por mes", 7 days free with no card, "Hasta 5 clases procesadas por día", with taxes added by Polar.
  - A "¿Por qué de pago?" explanation and a privacy reassurance.
  - There is no local-currency hint (for example, approximate UYU or ARS) and no annual option. The latter may be intentional.
- **Observed trust:** "Hecho en Uruguay", the privacy statements, the FAQ on data storage and training, and the explicit note that minute citations only exist for audio or video. All of this is honest and specific. Nothing comes from students themselves, such as a quote, a university name or a number of classes processed.
- **Observed mobile first screen** (`iphone13-fold.png`): the H1, lede, CTA and fine print are visible, and the CTA ends at y=441. The rest of the first screen is the empty deck card, "Deslizá el dedo por las palabras del fondo". The product frame showing a cited answer only starts at y=707 and is not visible in the first viewport.

### Inferences
- **Fix 4 (mobile first screen):** on phones under 700 px, move `.hero .frame` above `.deck`, or hide the deck until the first touch. The cited answer is the product's differentiator and should be visible within the first one or two swipes.
- **Fix 8 (social proof):**
  - Put two or three short, named student quotes (first name, course and university) under the plan card or just above `.close`.
  - Add a 20–30 s muted screen recording of the real app turning one class into its materials, with a poster image and `preload="none"` so LCP is not affected. It could sit in or next to the materials frame.
  - These only become possible once real users agree to be quoted. Do not invent them: LANDING.md's "Copy that must stay true" rule applies.
- **Pricing (optional):** add a line such as "≈ $U 480 por mes", only if it can be kept accurate.

### Gaps
- No analytics or field conversion data exists by design (the page uses no third-party analytics), so none of these conversion ideas can be ranked by measured impact. A/B testing or qualitative tests with students would be needed.
- No primary NN/g or Baymard article on landing-page social proof or value propositions was reachable in this session. The search results surfaced only secondary sources.
