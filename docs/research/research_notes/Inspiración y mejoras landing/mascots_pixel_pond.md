# Mascots, companions, pixel art and pond aesthetics (inspiration for the Studere landing)

> Method note: researched 2026-12-04 via web search. Direct page fetches were blocked by the session's network allowlist (developer.mozilla.org and tomshardware.com failed to resolve), so most findings come from search-result summaries of the cited pages, not full reads. Claims that rest only on secondary or community sources are marked as such. Inferences are my own and are labelled.

## Q1. Which websites/products use a mascot or companion well, and what makes them delightful vs. annoying (incl. Clippy lessons and NN/g on humanized assistants)?

### Takeaway
Companions fail when they interrupt uninvited, are hard to dismiss, and give obvious or irrelevant help (Clippy); they succeed when they are reactive (respond to the user, e.g. Neko sits when the cursor stops), cheap to ignore, and tied to a real job. NN/g warns that humanizing AI is a "trap" except for relational jobs such as tutoring, which is exactly el profe's role, so the persona is defensible if it stays short, useful and skippable.

### Cited Findings
**Clippy (Office Assistant, 1997–2007)**
- The main complaints: unsolicited interruptions (the canonical example: typing "Dear" made Clippy pop up offering to help write a letter), being hard to turn off (in Office 97 the off switch was buried in options many users never found), and tips that were irrelevant or too basic. — [BGR](https://bgr.com/2155953/what-happened-to-clippy-why-microsoft-retired-office-assistant/); [Mental Floss](https://www.mentalfloss.com/technology/computers/tragic-life-clippy-worlds-most-hated-virtual-assistant); [Business Insider (exec who killed Clippy)](https://www.businessinsider.in/why-microsoft-offices-clippy-had-to-die-according-to-the-microsoft-exec-who-killed-him/articleshow/51640198.cms)
- Microsoft responded by turning the assistant off by default in Office XP and removing it in Office 2007. — [BGR](https://bgr.com/2155953/what-happened-to-clippy-why-microsoft-retired-office-assistant/); [Tom's Hardware (2026 retrospective, "lives on in 100 copilots")](https://www.tomshardware.com/software/windows/clippy-microsofts-hapless-office-assistant-was-retired-25-years-ago-today-its-irritating-spirit-lives-on-in-100-copilots) (not fetched; title only)
- Clippy grew out of Microsoft Research's Lumiere project (started 1993), which used Bayesian user models plus expected utility to decide *when* and *how* to help; the shipped assistant was described as a partial implementation. — [Horvitz et al., Lumiere (UAI 1998)](https://www.microsoft.com/en-us/research/publication/lumiere-project-bayesian-user-modeling-inferring-goals-needs-software-users/); [Eric Horvitz Lumiere page](https://www.erichorvitz.com/lum.htm)
- A secondary account argues Clippy's guesses about intent were reasonable, but its repeated prompting ignored social conventions about when to interrupt. — [LessWrong post quoting 2001 article](https://lesswrong.com/posts/8Cdn7z7eM7CWs87Xm) (secondary)
- One Clippy designer said in 2023 that he was embarrassed by it. — [The Register, 2023-06-12](https://www.theregister.com/2023/06/12/clippy_designer_embarrassed) (title only, not read)
- Claims that women in particular disliked a "leering" Clippy are contested and weakly sourced. — [Softpedia](https://news.softpedia.com/news/another-reason-some-didn-t-like-microsoft-clippy-it-was-just-too-masculine-485373.shtml)

**NN/g and research on anthropomorphic agents**
- NN/g: humanizing AI is a tactic that "gets in the way" of users; teams do it to boost engagement metrics, and it can make users overlook errors. NN/g calls it a trap *unless* the product solves relational problems such as companionship, creative collaboration or **tutoring**. — [NN/g, "Humanizing AI"](https://nngroup.com/articles/humanizing-ai); [NN/g video "Humanizing AI Does Not Help Your Users"](https://www.nngroup.com/videos/humanizing-ai-does-not-help/)
- NN/g also reports users are more likely to follow AI advice they see as *smart* rather than *emotional*. — [NN/g, smarts vs emotion and trust](https://www.nngroup.com/articles/smarts-emotion-trust-ai/)
- Academic results are mixed: agent realism had no significant effect on usability in a serious-games study; anthropomorphic feedback was preferred on some factors with inconclusive effectiveness gains; an embodied assistant lowered reported task load vs. a voice-only one. — [arXiv 2310.17300](https://arxiv.org/pdf/2310.17300.pdf); [Murano & Mohd Tuah 2010](https://scitepress.org/PublishedPapers/2010/28943/pdf/index.html); [Bruder, Welch et al. (UCF)](https://par.nsf.gov/servlets/purl/10176848)

**Duolingo / Rive**
- Duolingo uses Rive for interactive characters; Rive's blog documents Duolingo's AI video call where the character Lily is an interactive Rive rig, and Duolingo's blog covers character visemes (mouth shapes for lip-sync). — [Rive blog: Duolingo Lily](https://rive.app/blog/duolingo-s-ai-powered-video-call-brings-lily-to-life); [Duolingo blog: world character visemes](https://blog.duolingo.com/world-character-visemes)
- Community tutorials (2025, not primary) describe Duo-style Rive rigs as state machines: idle loop, then transitions to reaction states (e.g. idle to writing) driven by inputs. — [dev.to step-by-step](https://dev.to/uianimation/building-a-duolingo-style-interactive-mascot-in-rive-step-by-step-guide-2d5c); [earezki summary, 2025-11-13](https://earezki.com/ai-news/2025-11-13-building-a-duolingo-style-interactive-mascot-in-rive-step-by-step-guide/)

**Neko / cursor pets**
- oneko.js (adryd325) is a port of the 1980s xneko: a cat chases the pointer and **sits/sleeps when the mouse stops**; it is one JS file plus a 256x128 px spritesheet. Many forks/ports exist (Svelte 5 port, scaling fork, Firefox add-on, 2024 userscript "Oneko WebMate"), and a Jan 2026 tutorial shows adding it to a page. — [adryd325/oneko.js](https://www.github.com/adryd325/oneko.js); [onekoshima explainer](https://onekoshima.pages.dev/oneko.html); [svelte-neko](https://github.com/yuna0x0/svelte-neko); [Oneko WebMate](https://greasyfork.org/scripts/465955-oneko-webmate); [Waqas blog tutorial, 2026-01-10](https://waqas-blog.vercel.app/blog/tutorial/how-to-add-a-playful-kitten-to-your-webpage)

**Bruno Simon (playable portfolio)**
- Bruno Simon's new portfolio (drivable 3D world) received Awwwards Portfolio Honors (Dec 2025), a Developer Award and Site of the Month (Jan 2026), with an Awwwards case study (2026-03-11). The original 2019 version was Site of the Day (2019-11-11). — [Awwwards: Bruno's Portfolio](https://www.awwwards.com/sites/brunos-portfolio); [Awwwards case study](https://www.awwwards.com/brunos-portfolio-case-study.html); [Pastel blog (400k visitors)](https://usepastel.com/blog/how-a-design-portfolio-got-the-attention-of-400-000-visitors)

### Inferences
- The profe's trigger ("inflates when the visitor stops scrolling") is Neko's pattern (react to stillness), which reads as *responsive*, not Clippy's pattern (react to content the user is producing with an offer of help). Keep it that way: the profe should comment on what is on screen, never ask the visitor to do something.
- Clippy rules to encode as hard constraints: (1) one obvious, persistent dismiss ("callar al profe") that survives reloads (localStorage); (2) a cap on appearances per session; (3) never block or cover the CTA or the card the visitor is reading; (4) each line must say something non-obvious about the feature (no "¡Hola! ¿Necesitás ayuda?").
- NN/g's "tutoring" exception supports a persona for a study app, but its "smart over emotional" finding suggests the profe's lines should be witty/informative rather than gushing or emotive.
- Rive is the natural tool if the profe later needs a state machine (idle, inflate, talk, point, deflate) on the DOM; but because the pond is already a pixel canvas, a hand-rolled sprite state machine keeps one rendering system. Duolingo's viseme work hints at a cheap trick: 2–3 mouth frames toggled per typed character.
- Stripe/Linear easter eggs, Poolsuite, Teenage Engineering and The Browser Company were not researched in depth (see Gaps).

### Gaps
- No full text read of any Clippy post-mortem; findings come from search summaries. No formal Microsoft post-mortem was found.
- No NN/g article specifically on animated assistants or tooltip/onboarding interruption frequency was surfaced in search.
- Not covered: Stripe/Linear easter eggs, Poolsuite, Teenage Engineering, The Browser Company (Arc) mascots/delight, Framer/Rive marketplace mascots beyond Duolingo. No measured data (e.g. dismiss rates) on web mascots found.

## Q2. Pixel art on the modern web: crisp rendering, palettes, motion, and pixel water (wakes, ripples, splashes, surfacing); koi pond / aquarium experiments

### Takeaway
Crisp pixel sprites need three things together: a low-res backing canvas with `imageSmoothingEnabled = false`, CSS `image-rendering: pixelated` with an *integer* upscale, and positions snapped to whole (art) pixels. For koi behaviour, boids-style steering (separation/alignment/cohesion + wander + soft edge avoidance) is the standard and there is a Canvas 2D koi-pond reference implementation; for water, heightmap ripples and "keep the shader at pixel resolution" are the key techniques.

### Cited Findings
**Crisp rendering**
- `CanvasRenderingContext2D.imageSmoothingEnabled = false` disables smoothing of scaled images in canvas. — [MDN imageSmoothingEnabled](https://developer.mozilla.org/en/docs/Web/API/CanvasRenderingContext2D/imageSmoothingEnabled)
- When the canvas is displayed larger than its backing store, CSS `image-rendering: pixelated` (or `crisp-edges`) is required too; image pixels must be drawn at integer multiples of canvas pixels, otherwise some pixels render larger than others; non-integer devicePixelRatio is the main source of uneven pixels. — [MDN, Crisp pixel art look](https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look)
- High-DPI canvas: size the backing store as CSS size x devicePixelRatio; `devicePixelContentBox` (ResizeObserver) gives exact device-pixel sizes for pixel-perfect rendering. — [web.dev High DPI Canvas](https://web.dev/articles/canvas-hidipi); [web.dev devicePixelContentBox](https://web.dev/articles/device-pixel-content-box)
- Fractional destination coordinates still blend/shimmer even with smoothing off; round positions (in art pixels) when moving. — [Kirupa forum: crisp sprites on 120Hz](https://forum.kirupa.com/t/how-do-you-keep-pixel-art-sprites-crisp-while-moving-smoothly-on-a-120hz-display/680566); [Kirupa: scrolling without jitter](https://forum.kirupa.com/t/how-do-you-keep-pixel-art-scrolling-stable-without-smearing-or-jitter/680988) (community); [phoboslab "Drawing pixels is hard" (2012)](https://phoboslab.org/log/2012/09/drawing-pixels-is-hard)

**Palette**
- Lospec has water palettes (e.g. #murkywater10, low-saturation greens/blues; #leopoldsdreams, desaturated blues) and warm hue-shifting palettes (#ssunset7, #honeygb, white-yellow to dark purple); a "moody" palette uses cold highlights and warm lowlights; one palette's notes shift water hue from cold blue to warmer cyan as brightness rises. — [Lospec tag: hue shift](https://lospec.com/palette-list/tag/hue%20shift); [Lospec tag: warm](https://lospec.com/palette-list/tag/warm); [Lospec tag: ocean](https://lospec.com/palette-list/tag/ocean); [Lospec tag: moody](https://lospec.com/palette-list/tag/moody)
- Decide the light before the palette so shadow/highlight hue shifts are consistent; under warm light, shadows read cooler. — [Adobe pixel art palette guide](https://www.adobe.com/uk/products/firefly/discover/pixel-art-colour-palette.html)

**Motion (squash/stretch, idle)**
- Pedro Medeiros (Saint11 / Pixel Grimoire) has dedicated tutorials "#36 Squash and stretch" and "#39 Character idle" (free, via Patreon/Medium); he notes squash-and-stretch makes simple animations feel more fluid. — [Pixel Grimoire #3 (Medium)](https://medium.com/pixel-grimoire/how-to-start-making-pixel-art-3-c9eb70270fa1); [list of his tutorials (community)](https://ui.lemm.ee/post/2976406)
- In pixel art even 1 px of change reads as squash/stretch; idle cycles can start small and expand. — [Pixnote animation basics](https://pixnote.net/en/learn/animation); [itch.io idle tutorial](https://itch.io/blog/559673/pixel-art-idle-cycle-animation-tutorial)
- The 12 principles applied to pixel art (follow-through, overlapping action, etc.) are covered in a dedicated pixel tutorial and a 2023 write-up. — [penusbmic: 12 principles in pixels](https://penusbmic.itch.io/pixel-art-tutorial-12-principles-of-animation-applied-to-pixels); [cxong, 2023-03](https://cxong.github.io/2023/03/12-principles-of-animation)

**Koi behaviour**
- `koi-pond` (Codeberg): Canvas 2D, zero runtime deps; each fish combines separation, alignment and cohesion, a soft edge-avoidance turn, and random wander. — [codeberg.org/landrew/koi-pond](https://codeberg.org/landrew/koi-pond)
- Wander = steer toward a point on a circle projected ahead (wander distance + wander radius) to drift without being erratic; behaviours are combined by weighting and capping steering forces. — [Nature of Code: Autonomous agents](https://natureofcode.com/autonomous-agents/); [boid npm](https://npmjs.com/package/boid); [HWS course handout 2025](https://math.hws.edu/~bridgeman/courses/120/f25/inclass/1112-boids.pdf)
- Framer marketplace has a "Schooling Fish" component (fish schools as a site element). — [Framer: Schooling Fish](https://www.framer.com/marketplace/components/schooling-fish/)

**Water, wakes, ripples**
- Al-Ro's ripple project: a heightmap ripple sim where the cursor leaves a wake; the heightmap offsets each pixel to sample a source image (refraction-like distortion). — [al-ro.github.io/projects/ripple](https://al-ro.github.io/projects/ripple/)
- A Three.js pen spawns ripples behind a moving boat with tunable ripple strength, fade speed and spawn distance (a direct model for a koi wake). — [threejs discourse: screen-space ripples](https://discourse.threejs.org/t/screen-space-water-ripples-with-world-space-player-movement-in-three-js/87814); [CodePen the-red-reddington](https://codepen.io/the-red-reddington/pen/emZJxZp)
- Pixel water shaders: keep the effect at the game's pixel resolution, since non-pixel-res shaders look jarring next to pixel art; there are top-down 2D pond shaders and pixel water assets. — [godotshaders: Pixel Art Water](https://godotshaders.com/?p=6430); [godotshaders: Pond Water Shader 2D top-down](https://godotshaders.com/shader/pond-water-shader-2d-top-down/); [estivalbloom pixel water](https://estivalbloom.itch.io/pixel-water); [80.lv pixelated water shader](https://80.lv/articles/this-pixelated-water-shader-looks-weirdly-fascinating)
- A procedural mosaic-like pond shader with swimming koi among lily pads exists as a material breakdown (inspiration for "koi under cards"). — [80.lv koi pond shader](https://80.lv/articles/stunning-mosaic-like-procedural-animated-pond-shader-with-swimming-koi)

### Inferences
- Concrete pipeline for Studere: render the whole pond into a small offscreen canvas at "art resolution" (e.g. viewport/3 or /4), snap fish positions to integers there, then `drawImage` to the visible canvas at an integer scale (smoothing off, `image-rendering: pixelated`). Compute the scale from `devicePixelContentBox` so pixels stay square on 1.25x/1.5x screens. Keep page DOM at normal resolution; only the pond is pixelated.
- Koi swimming *under* cards: draw fish into the pond layer, then draw the card silhouettes as a darker "shadow/occlusion" mask at art resolution (or simply put cards above the canvas in z-order and let fish pass beneath). "Surfacing through a card" = briefly raise that fish to a canvas *above* the card for a few frames with a 1–2 px ring splash, then sink back.
- Wake: cheapest convincing approach is a particle trail of 1–2 px "V" marks spawned every N px of travel, fading through 2–3 palette steps (not alpha blends, to stay on-palette). A heightmap ripple (Al-Ro style) computed at art resolution is the richer option; dithering instead of alpha keeps it pixel-honest.
- Swimming read: drive tail frames by speed (faster = faster tail cycle), add 1 px body bend toward the turn direction (secondary motion), and give the profe's inflate a 1-frame squash before and a 1-frame overshoot after (Medeiros-style squash/stretch).
- Palette: warm paper page suggests a "warm light" scene: cooler, desaturated teal for water shadows/ripples, warm oranges/golds for koi, and the gold profe as the highest-saturation element so he reads as the protagonist.

### Gaps
- No specific CodePen/Shadertoy/Awwwards site found that combines *pixel art + koi + wake*; references are pieces to combine.
- Did not access Medeiros' actual squash/stretch and idle tutorials (only titles/references).
- No source found on pixel "splash/surfacing" animation specifically; recommendations above are inference.
- Not surveyed: specific modern sites with strong pixel aesthetics (e.g. Poolsuite) due to tool-call budget.

## Q3. Typewriter / dialogue text: timing, sound-free cues, readability, accessibility, skipping

### Takeaway
Games type at roughly 20–50 characters/second with automatic extra pauses after sentence punctuation, and always allow skipping (first input completes the line). For accessibility, hide the animated letters from screen readers and expose the full sentence once (aria-label or a polite live region with aria-atomic), and render instantly under reduced motion.

### Cited Findings
- Yarn Spinner exposes a default characters-per-second and inline markup to change speed mid-line; speed 0 shows text instantly; pause markers are ignored while skipping. — [Yarn Spinner Classic RPG add-on docs](https://docs.yarnspinner.dev/yarn-spinner-for-unity/unity-add-ons/classic-rpg)
- Godot Dialogue Manager label: default 0.02 s per character (~50 cps), automatic pauses after sentence-ending punctuation, no pause if the next char is a closing quote/bracket, ignores periods in common abbreviations; skip action configurable. — [dialogue_label.gd source](https://git.uni-greifswald.de/GAIM/gaim/raw/branch/main/addons/dialogue_manager/dialogue_label.gd)
- Explicit wait tags are used for pauses after other punctuation (commas, dashes). — [Project Misfits dialogue styling conventions](https://projectmisfits.github.io/assets/narrative/Dialogue%20Styling%20Conventions.pdf)
- Players value adjustable text speed; defaults are often felt as too fast or too slow; in one game, max speed removes punctuation pauses. — [Steam discussion](https://steamcommunity.com/app/1903340/discussions/0/592895604607241667) (player opinion); [Bug Fables text-advance internals](https://aldelaro5.github.io/Bug-Fables-Internal-Docs/SetText/Related%20Systems/Text%20advance)
- Word-wrap pitfall: typing letter by letter makes words jump to the next line mid-word unless the full line's layout is computed first. — [eev.ee, "Word-wrapping dialogue" (2016)](https://eev.ee/blog/2016/10/20/word-wrapping-dialogue/)
- Screen readers announce typewriter text chaotically letter by letter; fix by putting the full text in `aria-label` on the container and `aria-hidden="true"` on the animated span, or by announcing once through an `aria-live` region with `aria-atomic="true"`. — [Savvas Stephanides, typewriter a11y](https://savvas.netlify.app/accessibility/typewriter); [cyishere: a11y of typewriter animation](https://cyishere.vercel.app/blog/a11y-of-typewriter-animation); [use-typewriter-animation a11y guide](https://doguyilmaz.github.io/use-typewriter-animation/docs/guides/accessibility)
- `aria-live="assertive"` is for urgent messages and interrupts speech; `polite` is the default choice. — [MDN ARIA live regions](https://developer.mozilla.org/docs/Web/Accessibility/ARIA/ARIA_Live_Regions)
- Typewriter effects should respect `prefers-reduced-motion`; purely decorative typing may not need announcing at all. — [cyishere](https://cyishere.vercel.app/blog/a11y-of-typewriter-animation); [react-type-animation a11y](https://react-type-animation.netlify.app/accessibility)

### Inferences
- Suggested profe defaults: ~30–40 cps (lines are short), +250–400 ms after `.`/`?`/`!`, +100–150 ms after `,`; after the line finishes, hold for roughly reading time (e.g. 1.5 s + 60 ms per character) before fading.
- Pre-layout the full sentence invisibly (all characters present with `visibility:hidden` / transparent color, revealed per char) to avoid eev.ee's mid-word reflow and layout shift; since there is no box, a reserved-size text block also prevents CLS.
- Sound-free cues for "talking": 2-frame mouth flap synced to visible characters (pause on punctuation), a 1 px head bob per word, and a blinking cursor/ellipsis while "thinking" (when picking AI content later).
- Skip: any click/tap/keypress while typing completes the line instantly; a second one dismisses. Escape always dismisses. Under reduced motion, show the full line at once and skip the inflate animation.
- Accessibility: since the profe's lines describe features, render them as real text with `aria-hidden` on per-letter spans and a single polite live region update per line, or treat them as decorative (and ensure the same info is in the card copy) and hide entirely; do not do both.

### Gaps
- No empirical study found on optimal web typewriter speed for reading comprehension; the 20–50 cps range comes from game engine defaults.

## Q4. Motion design principles for companions: follow/lag, easing, attention budget, frequency caps, reduced motion

### Takeaway
Use a damped spring (near-critical damping) for anything that follows a target; scale ambient motion back and give a pause control because WCAG 2.2.2 covers auto-started motion over 5 s and 2.3.3 covers interaction-triggered motion; honour `prefers-reduced-motion`. No source gives numeric frequency caps for mascots, so caps must be set by judgement and testing.

### Cited Findings
- Damped spring force: F = -k(x - target) - c·v; critical damping c = 2·sqrt(k·m) reaches the target fastest without oscillation; damping ratio < 1 overshoots, = 1 none. Near-critical damping is recommended for cursor-tracking UI. — [Microsoft Learn: spring animations](https://learn.microsoft.com/en-us/WINDOWS/APPS/develop/composition/spring-animations); [dev.to: spring physics with custom damping in JS](https://dev.to/hexshift/how-to-create-physics-based-spring-animations-with-custom-damping-in-javascript-1e08)
- Motion's "follow pointer with spring" example uses `useSpring` (example config stiffness 300 / damping 20, i.e. slightly underdamped). — [Motion examples: follow pointer with spring](https://examples.motion.dev/react/follow-pointer-with-spring/tutorial)
- WCAG 2.3.3 Animation from Interactions (AAA): non-essential motion triggered by interaction (e.g. scroll) should be disable-able; scroll-linked motion can cause dizziness/nausea for vestibular disorders. Technique C39: use `prefers-reduced-motion` to suppress it. — [W3C Understanding 2.3.3](https://w3.org/WAI/WCAG21/Understanding/animation-from-interactions); [W3C Technique C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html)
- WCAG 2.2.2 Pause, Stop, Hide applies to motion the page starts on its own. — [W3C Understanding 2.3.3 (WCAG 2.1 note)](https://w3c.github.io/wcag21/understanding/animation-from-interactions.html); [Yale: animated content and timing](https://usability.yale.edu/digital-accessibility/accessibility-resources/accessibility-articles/animated-content-and-timing)
- `prefers-reduced-motion` reflects the OS setting; sites may add an on-page toggle as a fallback. — [MDN media queries for accessibility](https://developer.mozilla.org/en-us/docs/Web/CSS/Guides/Media_queries/Using_for_accessibility); [web.dev Learn Accessibility: motion](https://web.dev/learn/accessibility/motion)
- Lumiere framed assistance as an expected-utility decision: only act when the expected benefit of helping outweighs the cost of interrupting. — [Horvitz Lumiere](https://www.erichorvitz.com/lum.htm); [Horvitz, Principles of mixed-initiative UI / IUI97](https://www.erichorvitz.com/CompellingUI_AI_IUI97.pdf)

### Inferences
- The swimming koi are page-initiated motion lasting > 5 s, so 2.2.2 (Level A) implies a visible pause/"calmar el estanque" control; under `prefers-reduced-motion` show still or very slow koi with no wake and an instant profe (no inflate, no float path, text shown whole).
- Follow/lag: the profe's float to a feature = spring toward the target with ζ about 0.8–1 (a tiny settle, no wobble); koi = steering forces (Q2), not springs. Add a short anticipation (shrink 1 px) before moving and a squash on arrival.
- Attention budget (judgement, no source): profe appears only after ~1.5–2 s of scroll idle, at most once per section, at most ~4–6 lines per visit, never during active scrolling or while the pointer is over a CTA, and backs off entirely after one dismiss. Keep the koi away from the text the user is reading (a repulsion field around the reading line / hovered card).
- Ending set piece (koi spell "Studere", whale eats it): play once per session, trigger on reaching the footer, skippable, and replaced by a static composition under reduced motion. Randomising the predator (whale/sharks/gold school/mate) rewards return visits, as easter eggs do.
- Interaction to "touch the page" later (flip flashcards, switch tabs): the companion should act on real UI the visitor can then use, and always return control (never leave a tab switched against the user's last choice).

### Gaps
- No source found with numeric frequency caps or attention budgets for website mascots, nor NN/g research specifically on animated assistants' interruption rates.
- No article read in full from a named motion designer (e.g. on companion "aliveness" / idle micro-motion) within the budget.
