# Landing: el profe que te acompaña (koi ↔ tutor)

## Intent
The landing should feel alive and unmistakably Studere. A pixel tutor ("el profe") keeps the visitor
company from the end of the hero to the footer: while you scroll he is a koi that swims along; when you
stop he reassembles into a person beside what you are looking at and points at it. People who rush past
get an optional 20-second guided tour. The owner asked for this after seeing the koi and the "S" shapeshift.

## Goals
- One companion, always present after the hero, built from the same pixels as the koi.
- Scroll → koi that follows; stop (~0.9 s) → tutor beside the most relevant thing on screen, pointing, one short line.
- Fast scroll → the tutor offers a walkthrough (Mostrame / No, gracias). Only if accepted does it move the page.
- Fix the backward drift of the koi while scrolling.
- Koi a bit bigger, more active and smoother; richer interactions.

## Non-goals
- Character animation tools (Rive/Lottie), sound, analytics.
- Changing the app UI or copy outside the landing.

## Anti-goals (failure even if it "works")
- Moving the page without the visitor saying yes.
- Covering content or catching clicks outside the tutor's own bubble.
- Jank: the page must stay at 60 fps; everything pauses off-screen or in a hidden tab.
- Anything moving with reduced motion on.

## Approaches
1. **Pixel tutor in the same canvas as the koi (picked).** Sprite frames (idle, walk, point, wave), particle
   morph koi ↔ tutor reusing today's shapeshift. Coherent with the koi, light, no libraries. Limit: ~72×110 px figure.
2. SVG illustrated tutor with a pixel "poof". Sharper, but two styles and a weaker transformation.
3. Rive/Lottie character. Studio quality, but needs outside design work and ~150 KB.
Picked 1 by the owner: the pixel-to-person transformation only works if both are made of the same pixels.

## Design
**Character.** ~12×18 cells, 6 px cells (5 on phones): dark hair, glasses, skin, marker-yellow sweater, ink
trousers, a book under the arm. Frames: idle (2, breathing/blink), walk (2), point (arm out toward the target),
wave. Flips to face the target. Bubble: DOM element next to him (paper, ink text, "Stude" not used: he is "el profe").

**States.** `koi` (follows: swims toward a point ~60% down the viewport on the free side, reacts like the other
koi) → after 0.9 s without scroll `assemble` (0.7 s particles) → `tutor` (walks along the gutter to the spot,
points, says the spot's line, idles) → any scroll `disassemble` (0.4 s) → `koi`. Spots are elements with
`data-spot` and `data-spot-say` (hero frame cite, each tab of "De una clase", Stude answer, aquarium, price, FAQ).
He picks the spot nearest the viewport centre; each line shows once, then he only points and idles.

**Placement.** Wide screens (≥1280): the gutter beside the content, on the side of the target. Narrower: bottom-left
corner, bubble above him. He never takes pointer events; only the bubble's buttons do.

**Fast-scroll offer.** Scroll speed > ~3,000 px/s for 300 ms after the hero, once per visit (sessionStorage):
he assembles and asks "¿Vas rápido? Te muestro lo importante en 20 segundos." with **Mostrame** / **No, gracias**.

**Walkthrough (only after "Mostrame").** 4 stops, smooth programmatic scroll between them, ~5 s each:
1. the hero frame: points at the cited line and plays the "Clase, 12:40" chip;
2. "De una clase": steps through the four tabs (in pinned mode, by scrolling to each step);
3. Stude's answer with the minute;
4. the price.
A bar in the bubble shows progress, with **Salir**. Esc, wheel, touch or a key press ends it and hands control back.
Focus goes to the bubble's first button when it opens and back to where it was when it closes.

**Koi.** Stop shifting them on scroll (the bug); instead tilt and slow them against the scroll direction for a
moment. Cells 7 px (6 on phones), bodies a bit thicker and longer. Livelier: short darts, gentle schooling between
the ambient koi, a fast cursor startles them, a slow cursor attracts them, hold the mouse down to call them, food
and click-to-scatter stay. The "S" shapeshift is replaced by the tutor; card/book shapes go away.

**Finale.** When the closing band ("Tu próxima clase, lista para estudiar") is in view and the page is at rest,
all koi and the profe swim to the empty band area and their pixels assemble the word "Studere" (pixel lettering in
the wordmark's style, marker underline). After ~2 s a big pixel whale (~4× a koi, ink with marker belly) crosses
from the side, opens its mouth and swallows the word letter by letter, then swims off; a few bubbles rise and the
koi pop back out of the bubbles (nobody gets hurt), and the profe waves. Once per visit; replays if you click the
band's empty space. The CTA button stays clickable and is never covered.

**Finale variants (easter eggs).** What eats or carries off the word depends on what the visitor did on the
page, checked in this order (first match wins), whale as the default:
1. Typed "mate" → a giant pixel mate drinks the letters through the bombilla, then steam spells "Buen estudio".
2. Completed the hero deck (8 de 8) → the letters flip into flashcards that fan out and stack into a deck.
3. Fed the koi until the gold one appeared → a school of gold koi carries the word off like a banner.
4. Scared the koi 8+ times (clicks near them) → cartoon sharks swim in and eat the word; the koi hide behind the profe.
5. Took the walkthrough → the whale arrives, and the profe rides it waving.
6. Default → the whale eats the word.
The band's empty space replays the same variant; a tiny line under the band names it once
("Final secreto 2 de 6"), so people know there are others.

**Reduced motion / no JS.** Nothing of this renders; the page reads as it does today.

## Left to the builder
Exact pixel art, timings, the spot lines' wording (Rioplatense, short), and the gutter maths.
