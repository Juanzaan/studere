# Scrollytelling and motion-driven product landings: examples, techniques, pitfalls (for the Studere landing)

Research date: 2026-12-04. Method note: page fetching was blocked in this session for web.dev, developer.chrome.com and caniuse.com (network allowlist), so the findings below come from search-result content and snippets of those pages, not full-page reads. Where a claim rests on a secondary or unverified source it is flagged.

## Which product landings (2024–2026) are praised for scrollytelling / showing the product in motion, and what do they do per section?

### Takeaway
The pattern behind the most-cited examples is consistent: show the real product UI moving (looping micro-demos or scroll-scrubbed sequences) in place of static screenshots, pin a "stage" while copy or states change beside it, and keep motion about the product rather than decoration. Apple remains the reference for pinned, scroll-scrubbed product reveals. I found few reliable, section-by-section primary teardowns of Linear, Vercel, Raycast or Arc from 2024–2026, and no Awwwards SOTD/SOTM edtech winner that matches Studere's case.

### Cited Findings
**Apple (AirPods / MacBook pages): the canonical pinned scrub**
- A tall wrapper section with a `position: sticky; top: 0; height: 100vh` stage; a `<canvas>` draws a pre-rendered image sequence, and the frame index = scroll fraction × frame count, so scrolling forward or back plays the "film" — [CSS-Tricks](https://css-tricks.com/?p=308477); [setproduct](https://setproduct.com/blog/how-to-3d-animate-scroll)
- Apple-style pages use video, an image sequence, or layered images; for fine scroll control, an image sequence on canvas is described as the most flexible — [ddingpy "Building an Apple-style scroll experience (MacBook Neo page)"](https://ddingpy.github.io/mynote/posts/building-an-apple-style-scroll-experience-like-the-macbook-neo-page)
- Apple reportedly falls back to a single static image on small screens and slower devices — [setproduct](https://setproduct.com/blog/how-to-3d-animate-scroll) (third-party reconstruction, not Apple source)
- A SitePoint accessibility review found Apple's scrolljacking the most accessible of the sites it reviewed — [SitePoint](https://www.sitepoint.com/scrolljacking-accessibility/)

**Linear**
- Uses looping animations of product actions instead of static screenshots, plus scroll-triggered transitions — [SaaSFrame](https://www.saasframe.io/examples/linear-landing-page)
- 2025 visual direction: less color, moving from blue-tinted monochrome toward black and white with fewer accents — [LogRocket](https://blog.logrocket.com/?p=186781)
- A long-scroll "Method" page explains the philosophy before showing the product; the claim that transitions are timed to scroll speed rather than position is unverified — [webtrends teardown](https://webtrends.pages.dev/posts/linears-method-page-teardown)
- Homepage restructured in early 2026 around human/agent workflows with embedded live widgets — [Department of Product](https://departmentofproduct.substack.com/p/deep-homepage-ux-explored); [webtrends 2026-04-28](https://webtrends.pages.dev/news/2026-04-28-linear-homepage-redesign) (secondary)
- Linear's own posts on design: [behind the latest design refresh](https://linear.app/now/behind-the-latest-design-refresh), [how we redesigned the Linear UI](https://linear.app/now/how-we-redesigned-the-linear-ui), [Linear liquid glass](https://linear.app/blog/linear-liquid-glass) (mobile lighting that shifts with scroll)

**Stripe**
- The famous animated mesh-gradient hero is a minimal WebGL implementation ("minigl") with a Gradient class, reverse-engineered by Kevin Hufnagl — [Bram.us](https://www.bram.us/2021/10/13/how-to-create-the-stripe-website-gradient-effect) (2021, still the reference). Copies pause the animation when off-screen via a scroll observer — [CodePen copy](https://codepen.io/cammac/pen/zYBWMgd)
- Stripe's own front-end post mentions performance tactics: `requestIdleCallback` and `backface-visibility` — [Stripe blog: Connect front-end experience](https://stripe.com/en-br/blog/connect-front-end-experience)
- A 2026 roundup cites Stripe's payments page for clean layout with a product screenshot in the hero — [Swipe Pages](https://swipepages.com/blog/landing-page-examples/)

**Others and general pattern**
- Advice from roundups: the hero should be an animated walkthrough of the product, not a sales pitch; "if you use animations, make them all about interaction with your product" — [DreamHost](https://www.dreamhost.com/blog/product-landing-page-design/); [Framer blog](https://www.framer.com/blog/landing-page-best-practices/)
- Figma's hero demonstrates the product through animated sections that respond to engagement — [Muffin Group](https://muffingroup.com/blog/modern-landing-pages)
- Codrops case studies: Jitter website behind-the-scenes (Sep 2025) — [Codrops](https://tympanus.net/codrops/2025/09/02/a-behind-the-scenes-look-at-the-new-jitter-website/); Weisdevice product storytelling (Oct 2025) and Windsurf Editor landing (Nov 2025) — [Codrops Oct 2025](https://tympanus.net/codrops/2025/10/), [Nov 2025](https://tympanus.net/codrops/2025/11/); Sticky Grid Scroll, a sticky section used as a fixed stage (Mar 2026) — [Codrops](https://tympanus.net/codrops/2026/03/02/sticky-grid-scroll-building-a-scroll-driven-animated-grid/); Horeca (Jun 2026), on motion without performance trade-offs and the mobile pinning problems — [Codrops](https://tympanus.net/codrops/2026/06/10/building-horeca-advanced-motion-design-in-webflow-without-the-performance-trade-offs/)
- Awwwards Site of the Month 2025 included Dropbox Brand (Feb, Daybreak Studio), Navigate (Apr, Resn), Anime.js (May), Tracing Art (Jul, Resn), Ponpon Mania (Oct; also Site of the Year 2025). Mostly brand or art sites, not SaaS product scrollytelling — [Awwwards SOTM archive](https://www.awwwards.com/inspiration_search/sites_of_the_month/)
- Closest edtech entry found: Papumba (educational app), Honorable Mention, May 10 2026 — [Awwwards mobile apps](https://www.awwwards.com/websites/mobile-app/)
- An unverified claim that animated heroes raise time on page by 27% — [DreamHost](https://www.dreamhost.com/blog/product-landing-page-design/) (original source not given; do not quote as fact)

### Inferences
- Studere already follows the strongest pattern (the product shown working: tutor demo citing the minute, terms flying into the deck). The best gains are likely in fidelity and choreography, not more effects: make the demos look like the real UI and loop cleanly, the way Linear does.
- The pinned "De una clase" section with four tabs follows the Apple/Codrops "sticky stage" grammar. It should keep the stage still and change only the content inside, with a visible progress indicator (tab underline or step dots tied to scroll) so users know how much pinned scroll is left.
- The "aquarium" with drifting words and the hero board are ambient motion. Stripe's lesson is to pause them when off-screen and keep them cheap.

### Gaps
- No primary, section-by-section breakdown of Vercel, Raycast, Arc or Rive landing pages surfaced; searches returned generic roundups. Godly.website and the Awwwards SOTD archive could not be fetched or filtered in this session.
- No Awwwards SOTD/SOTM 2025–2026 edtech or study-app landing with an interactive product demo was found.
- Linear's "scroll-speed-timed transitions" claim is unverified.

## Techniques without heavy libraries and browser support in 2026

### Takeaway
As of December 2026, CSS scroll-driven animations (`animation-timeline: scroll()/view()`) are Baseline Newly available (Chrome/Edge 115+, Safari 26, Firefox 159 from October 2026), so a no-library landing can use them as the primary mechanism, with a small IntersectionObserver fallback for older Firefox and iOS below 26. Same-document View Transitions are Baseline (Firefox 144, October 2025). Chrome 145 adds CSS scroll-*triggered* animations (`animation-trigger`/`timeline-trigger`), which are not cross-browser yet.

### Cited Findings
**Scroll-driven animations (`animation-timeline`)**
- Firefox 159 enables scroll-driven animations by default (October 2026); with Chrome, Safari and Firefox 159 support, the feature is "Baseline Newly available" — [web.dev, New to the web platform in October 2026](https://web.dev/blog/web-platform-10-2026) (from search snippet)
- Safari 26 supports it, including `view()` — [WebKit: A guide to scroll-driven animations with just CSS](https://www.webkit.org/blog/17101/a-guide-to-scroll-driven-animations-with-just-css/); [WWDC25 session 233](https://developer.apple.com/videos/play/wwdc2025/233/)
- Feature status pages — [caniuse](https://caniuse.com/wf-scroll-driven-animations); [web-features explorer](https://web-platform-dx.github.io/web-features-explorer/features/scroll-driven-animations); Firefox requests thread — [Mozilla Connect](https://connect.mozilla.org/t5/ideas/implement-css-scroll-driven-animations-animation-timeline/idi-p/116931)
- Gotcha: `animation-timeline` must be declared after the `animation` shorthand, or the shorthand resets it — [WebKit guide](https://www.webkit.org/blog/17101/a-guide-to-scroll-driven-animations-with-just-css/)
- A view progress timeline runs from when the subject starts intersecting the scroller until it stops — [Chrome for Developers](https://developer.chrome.com/docs/css-ui/scroll-driven-animations)
- Conflicting info: a DEV article claims Firefox 123+ and Safari 17.4+; this contradicts Mozilla and caniuse and should be ignored — [DEV](https://dev.to/chengyixu/css-scroll-driven-animations-the-end-of-javascript-scroll-listeners-4bij)
- Performance: scroll-driven animations inherit the CSS/WAAPI pipeline, so they can be hardware accelerated and keep running when the main thread is blocked; JS scroll listeners run on the main thread and receive scroll events asynchronously — [Chrome: scroll animation performance case study](https://developer.chrome.com/blog/scroll-animation-performance-case-study); [Chrome: video course post (Bramus)](https://developer.chrome.com/blog/scroll-driven-animations-video-course.md.txt)
- Only `transform`, `opacity` (and in some cases `filter`, `clip-path`) are reliably compositor-animatable; using a property the compositor cannot run silently falls back to the main thread — [web.dev animations overview](https://web.dev/articles/animations-overview); [Motion performance tier list](https://motion.dev/blog/web-animation-performance-tier-list)
- Firefox's own notes on scroll-linked effects (why JS scroll handlers desync from async scrolling) — [Firefox source docs](https://firefox-source-docs.mozilla.org/performance/scroll-linked_effects.html)

**Scroll-triggered animations (new, Chrome-only)**
- Chrome 145 ships CSS scroll-triggered animations: a named trigger via `timeline-trigger` (e.g. `timeline-trigger-source: view()`), and `animation-trigger` connects an animation that plays forwards on entry and backwards on exit. Blog dated Dec 12 2025; Intent to Ship Nov 18 2025; the blog recommends an IntersectionObserver fallback — [Chrome blog](https://developer.chrome.com/blog/scroll-triggered-animations); [Blink-dev Intent to Ship](https://groups.google.com/a/chromium.org/g/blink-dev/c/TZLFLjzt4II)
- Status page — [caniuse: scroll-triggered animations](https://caniuse.com/wf-scroll-triggered-animations)

**View Transitions**
- Same-document view transitions (`document.startViewTransition()`, `view-transition-name`) are Baseline Newly available as of Firefox 144 (Oct 16 2025); Firefox's first implementation lacked view transition types (fixed later around Firefox 147) — [web.dev](https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available); [Bugzilla 2001878](https://bugzilla.mozilla.org/show_bug.cgi?id=2001878)
- Cross-document (MPA) view transitions: Chrome docs list Firefox as unsupported; tracked in Bugzilla 1860854; I could not confirm a 2026 Firefox ship — [Chrome: View transitions in 2025](https://developer.chrome.com/blog/view-transitions-in-2025); [caniuse](https://caniuse.com/cross-document-view-transitions)

**Sticky / pinned stage and canvas**
- Pinned stage = tall section plus `position: sticky; top: 0` child; canvas image-sequence scrubbing as described above — [CSS-Tricks](https://css-tricks.com/?p=308477)
- Canvas/WebGL ambient animations should pause when off-screen (Stripe gradient copies use a scroll or intersection observer; libraries advertise "auto-pause when out of viewport") — [Bram.us](https://www.bram.us/2021/10/13/how-to-create-the-stripe-website-gradient-effect); [meshgradient docs](https://meshgradientweb.vercel.app/docs/introduction)
- Elements need their own compositor layer for transform/opacity updates to skip paint; `will-change` is the hint — [Motion tier list](https://motion.dev/blog/web-animation-performance-tier-list-2025)

**IntersectionObserver reveal pattern**
- Gate the hidden state on a JS-set class (e.g. `html.js` or `.animations-active`) so no-JS visitors never see content stuck at `opacity: 0`; unobserve after reveal; don't scroll-reveal above-the-fold content (hurts LCP); optional timeout to force reveal — [Drupal "animations safety net" CSS](https://dvdbrowser.law.virginia.edu/themes/contrib/baseplus/css/animations-safety-net.css); [camoa entrance animations guide](https://camoa.github.io/dev-guides/css/css-craft/entrance-animations); [JezDriver gist](https://gist.github.com/JezDriver/c61487588cb58070c062d5cf76afe5d2); [phantomstudios/reveal-on-scroll](https://github.com/phantomstudios/reveal-on-scroll)
- Use `@supports (animation-timeline: view())` to choose CSS vs. the IO fallback — [OpenReplay](https://blog.openreplay.com/css-scroll-animations-no-javascript/)

### Inferences
- Recommended stack for Studere (no libraries):
  1. Section rise-ins: `@supports (animation-timeline: view())` with `animation-range: entry 0% cover 30%` style ranges; fall back to the existing IntersectionObserver class toggle. Animate only `transform`/`opacity`.
  2. "De una clase" pinned tabs: a sticky stage inside a tall section. Drive the progress bar and tab underline with a named `view-timeline` on the section (pure CSS scrub). Switch the discrete tab content with a small IO or scroll-progress check, using CSS transitions (or `startViewTransition` for the tab content swap, which is now Baseline) so the swap is a timed crossfade rather than a scrubbed one. Discrete content scrubbed frame by frame reads as jittery.
  3. Hero board and aquarium: requestAnimationFrame or CSS keyframes on `transform` only, paused by IntersectionObserver when off-screen and on `visibilitychange`.
  4. Tutor self-playing demo: start on intersection (scroll-*triggered*, not scroll-*scrubbed*); later Chrome 145's `animation-trigger` can replace the IO, but IO stays required for Safari/Firefox.
- Because Firefox below 159 and iOS below 26 still circulate, the fallback must leave everything visible and usable, not hidden.

### Gaps
- Exact global-usage percentage for scroll-driven animations could not be retrieved (caniuse blocked).
- Whether Safari or Firefox have shipped scroll-triggered animations (`animation-trigger`) by Dec 2026 was not confirmed; assume Chrome-only.
- Firefox cross-document view transitions status in 2026 unconfirmed (not needed for a single-page landing).

## How to make interactions feel fluid: easing, durations, springs, choreography, interruptibility

### Takeaway
Use strong custom ease-out curves for things entering or responding, keep UI transitions under about 300 ms (larger choreographed reveals up to about 500 ms), use springs where motion must be interruptible or physical, and stagger children in short steps so a group reads as one gesture. Every major guide (Kowalski, Apple HIG, Material 3 Expressive) adds the same rule: motion must have a purpose and never be the only carrier of information.

### Cited Findings
- Emil Kowalski: ease-out is the best default for entering/responding elements (starts fast, settles gently); UI animations should usually be under 300 ms — [emilkowal.ski: Great animations](https://emilkowal.ski/ui/great-animations)
- His standards file: default to ease-out; "use custom easing curves — the built-in CSS easings are too weak"; use springs (no fixed duration) for drag with momentum, "alive" elements, interruptible gestures, mouse-tracking — [emilkowalski/skills STANDARDS.md](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md)
- Third-party summaries of his rules: button press 100–160 ms, dropdowns 150–250 ms, max about 300 ms for UI, about 500 ms for drawers — [tessl registry](https://tessl.io/registry/skills/github/emilkowalski/skill/emil-design-eng) (secondary; not verified against his course)
- web.dev: ease-outs in the 200–500 ms range for UI — [web.dev: Choosing the right easing](https://web.dev/articles/choosing-the-right-easing)
- Rauno Freiberg, "Invisible Details of Interaction Design" (July 2023): interaction design as making experiences "that fluidly respond to human intent"; examines momentum, interruptible gestures, pinch/swipe details — an observation essay rather than a guideline list — [rauno.me](https://rauno.me/craft/interaction-design)
- Apple HIG Motion: "Add motion purposefully, supporting the experience without overshadowing it. Don't add motion for the sake of adding motion"; don't rely on motion as the only way to communicate; avoid motion at the edges of the field of view (peripheral sensitivity); minimize or eliminate animations when Reduce Motion is on — [Apple HIG Motion](https://developer.apple.com/design/human-interface-guidelines/motion) (read via mirror; last updated July 2025)
- Material 3 Expressive (May 2025): moved to a spring-based motion system with tokens split into "spatial" (position, size, layout) and "effects" (fade, scale, color) springs — [Android Authority](https://www.androidauthority.com/google-material-3-expressive-features-changes-availability-devices-3556392); [Google Codelab](https://codelabs.developers.google.com/codelabs/mdc-102-objc); token values differ between libraries, so check m3.material.io for canonical values
- CSS can express spring-like curves via `linear()` easing (generated); not separately sourced here — see Gaps

### Inferences
- Practical values for Studere:
  - Section rise-in: translateY 16–24 px to 0 plus opacity, about 500–600 ms, `cubic-bezier(0.22, 1, 0.36, 1)` (strong ease-out); children staggered 40–80 ms, max about 5 staggered items before it feels slow.
  - Tab/state swaps in the pinned section: 200–300 ms crossfade plus small translate; outgoing faster than incoming.
  - Flashcard "fly into deck": treat it as a choreographed sequence — the term lifts (scale 1.05, 120 ms), travels on an ease-in-out arc (400–600 ms), the deck reacts with a small spring bump on arrival. Arrival feedback is what sells it.
  - Tutor demo typing: steady character rate, then the "cited minute" chip pops in with a short overshoot (spring). Let a click skip or replay the demo, which also makes it interruptible.
  - Ambient drift (hero board, aquarium): slow (10–30 s cycles), low amplitude, `linear` or sine-like easing; it should be calm, not attention-seeking, especially at the periphery per Apple HIG.
- Interruptibility for scroll: prefer CSS transitions (which retarget from their current value) over keyframes for state changes triggered by scroll direction, so fast up/down scrolling doesn't snap.

### Gaps
- Could not fetch Kowalski's article or the HIG page in full; the quotes come via search snippets and mirrors.
- No sourced guidance found on CSS `linear()` spring generation in this session.
- Rauno Freiberg's more recent (2024–2026) writing was not found.

## Pitfalls: scroll-jacking, pinned sections on mobile, motion sickness, reduced motion, CLS, battery

### Takeaway
The main risks for Studere are: (1) the pinned section feeling like scroll-jacking if it takes too long or changes scroll speed, (2) mobile viewport-unit jank with sticky stages, (3) ignoring `prefers-reduced-motion` for drift and parallax, and (4) reveal-on-scroll code that leaves content invisible or wastes battery on off-screen loops. Native scroll plus sticky positioning, which never alters scroll speed, avoids the worst of NN/g's findings.

### Cited Findings
**Scroll-jacking**
- NN/g usability testing: scrolljacking threatens user control and freedom, discoverability, attention, efficiency and task success; task-oriented users were far less patient than explorers; the worst cases changed scroll rate and duration while requiring reading; better tolerated when used for progressive disclosure and when few scroll interactions are needed to see a change; a Crypto.com page disoriented all participants — [NN/g Scrolljacking 101](https://www.nngroup.com/articles/scrolljacking-101/)
- NN/g distinguishes scroll fading (elements animate as you scroll) from scrolljacking (changing the OS scroll rate or direction) — [NN/g Scroll fading 101](https://www.nngroup.com/articles/scroll-fading-101/)
- Scrolljacking makes navigation hard, especially with assistive technology — [Webflow accessibility checklist](https://webflow.com/accessibility/checklist/task/avoid-scrolljacking); Jakob Nielsen calls it an egregious unwelcome pattern — [Jakob Nielsen Substack](https://jakobnielsenphd.substack.com/p/jakobs-law)

**Pinned/sticky on mobile**
- `100vh` ignores the dynamic browser UI; `dvh` tracks it live but causes scroll jank as the address bar resizes, and can make scroll snap jump to the next section — [WebKit bug 266835](https://bugs.webkit.org/show_bug.cgi?id=266835); [Ahmad Shadeed: new viewport units](https://ishadeed.com/article/new-viewport-units/)
- `svh` (small viewport) is the usual recommendation for stable full-height and sticky stages — [OpenReplay: fix 100vh](https://blog.openreplay.com/fix-100vh-mobile-viewport/)
- GSAP users see page jumps after pinned sections on mobile, caused by address-bar resize recalculation (fix: ignore mobile resize) — [GSAP forum](https://gsap.com/community/forums/topic/37244-page-jump-on-mobile-after-scrolling-past-scrolltrigger-pinned-section/)
- Pinned sections on mobile commonly produce "glitchy scroll, jittery sticky sections, pinned elements desyncing from their triggers" — [Codrops Horeca case study, Jun 2026](https://tympanus.net/codrops/2026/06/10/building-horeca-advanced-motion-design-in-webflow-without-the-performance-trade-offs/)

**Motion sickness / reduced motion**
- WCAG 2.3.3 Animation from Interactions (AAA): motion triggered by interaction can be disabled unless essential; parallax is called "often non-essential"; vestibular reactions can include nausea, migraines and needing bed rest — [W3C Understanding 2.3.3](https://w3c.github.io/wcag/understanding/animation-from-interactions.html)
- Sufficient technique C39: use the `prefers-reduced-motion` media query — [W3C C39](https://w3.org/WAI/WCAG22/Techniques/css/C39)
- Reducing motion must not hide content — [web.dev Learn Accessibility: motion](https://web.dev/learn/accessibility/motion)
- Apple's reduced-motion criteria: disable or change multi-axis, multi-speed, spinning and vortex effects; stop auto-advancing carousels and other ongoing motion or give a control to stop it; substitute dissolves or color shifts for full-screen motion — [App Store Connect: Reduced Motion evaluation criteria](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria)
- WebKit's "Responsive design for motion" (2017, still the reference for the media query) — [WebKit blog](https://webkit.org/blog/7551/responsive-design-for-motion/)

**CLS / invisible content / battery**
- Reveal code that sets `opacity: 0` in plain CSS leaves content invisible if JS fails; gate on a JS class, unobserve after reveal, don't reveal above the fold — sources in the techniques section above
- Animating non-compositor properties (top/left/height/width, box-shadow) triggers layout or paint each frame — [web.dev animations overview](https://web.dev/articles/animations-overview)
- Pausing off-screen canvas/WebGL loops is the standard way to limit GPU (and battery) cost — [meshgradient docs](https://meshgradientweb.vercel.app/docs/introduction); [Bram.us](https://www.bram.us/2021/10/13/how-to-create-the-stripe-website-gradient-effect)

### Inferences
- The pinned "De una clase" section: keep it short (about 1 viewport of scroll per tab, about 4 viewports total at most), never alter scroll speed, and make tabs clickable so users can jump (progressive disclosure, per NN/g). Show progress. On narrow screens consider unpinning and stacking the four views, or pin with `svh` heights and test with the address bar showing and hidden.
- Under `prefers-reduced-motion: reduce`: stop the hero drift and aquarium (show a static composed frame), replace fly-to-deck with a fade, show the tutor demo's final state (or play it only on an explicit click), keep the pinned tabs as plain clickable tabs. Content and meaning must survive.
- CLS: transform/opacity reveals don't shift layout (my understanding, not directly sourced); the real CLS risks are web fonts, late-loading demo media without reserved dimensions, and JS that inserts demo content. Reserve space for the board, demo and tab panels.
- Battery: pause all rAF loops when off-screen or the tab is hidden; cap particle/word counts on mobile; avoid `filter: blur()` animations on large areas.

### Gaps
- No sourced quantitative data on battery or CPU cost of CSS vs. JS scroll animation on mobile.
- No direct source confirming transform/opacity reveals are CLS-neutral (inference from how CLS is defined).
- No 2025–2026 user research beyond NN/g on pinned sections specifically.
