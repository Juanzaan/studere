# Landing: el profe v2 (koi dorado, globo con birrete) — design

Status: draft for approval · 2026-12-04 · builds on `2026-12-04-landing-tutor-design.md` (shipped on `claude/festive-franklin-4v8fwy`)

## Why

The first profe (a full-body pixel person who walks, points and talks in a white card with "Salir") steals the page. The landing exists to show the app; the companion should feel alive and help with that, not compete with it. The user wants him smaller, lighter, more fluid, and closer to the pond idea.

This is project 1 of 3. Project 2 (the profe touches the page: tabs, flashcards, zooms, objects from outside the page, unique animation styles) and project 3 (a library of AI-pre-generated explanations he picks from by situation; no live AI calls) come later and get their own designs. This one leaves room for them but builds neither.

## Goals

1. **El profe is the gold koi.** He swims as an `ogon` koi. When the visitor stops, his pixels inflate into a floating head: a round gold face with a mortarboard (birrete, ink, gold tassel), and the koi's tail fin hangs below as the balloon's string ("Cabeza B" on the mockup canvas). When the visitor scrolls, he deflates back into the koi.
2. **He moves between places.** While scrolling he swims in the scroll direction, always on screen, lagging a little, as if following. When the visitor stops he inflates where he is and floats to the target, bobbing and tilting toward where he is going, like a balloon pulled through air. On arrival he keeps bobbing and drifts aside if the cursor comes close. He never pops back to the spot he left.
3. **He talks less, without a box.** Text types itself letter by letter (~35 ms per character) next to his head, Space Mono, no card, no border, no shadow, no title, no buttons ("Hablar A"). A click or tap on the line completes it. Ink on light backgrounds, paper on dark ones. One short line, only the first time he stops at each part of the page; otherwise he floats quietly. The line fades after ~4 s.
4. **No "Salir" anywhere.** The walkthrough keeps working (offer with "Mostrame" / "No, gracias", which are the only buttons left), and it still ends on wheel, touch, Esc or any key but Tab/Enter/Space. After it ends the page stays where it is and the visitor scrolls freely.
5. **Koi swim under the app's cards** (approach B, chosen). Koi are not drawn inside the rects of the app frames (`.frame`, `.deck`, the material panels, the plan card): they slip under one edge and come out the other. Now and then (one koi, at most once every ~8 s, never over the element under the cursor) a koi surfaces through a card's edge: head and front of the body shown over the card for ~1.2 s with a small splash ring, then it dives again.
6. **Visible water motion.** Every koi leaves a wake: short pixel V-lines behind it that fade within ~0.6 s, stronger when it darts or turns sharply, plus a ripple ring when it surfaces, dives or eats. Noticeable but lighter than the koi themselves.
7. **No toasts.** The three pond notes ("pez que come de más…", the gold koi, "¿Y vos?") go away; `.pond-note` and `tell()` are removed.
8. **Gold koi prize kept.** At 7 bites a second gold koi appears (the profe's companion), silently. `flags.eaten >= 7` still picks the gold-school finale.
9. **Finales stay** (all six, the whale among them). Where the old profe sprite appeared (riding the whale, hiding from the sharks, waving at the end) the new head is used instead.

## Non-goals

- The profe touching, changing, zooming or bringing objects into the page (project 2).
- AI-generated content (project 3).
- Any change to the app itself, the hero transcript, the scroll story or the aquarium layout.

## Anti-goals

- He covers the CTA "Probar 7 días gratis", or text the visitor is reading.
- He feels like a pop-up: boxes, buttons, shadows, anything that reads as a web widget.
- Koi drawn over the app's cards (except the brief surfacing).

## Approaches (for "koi under the cards")

- **A. Pond canvas behind the content.** Cards hide the koi by themselves, but the hero, the aquarium and the closing band have opaque backgrounds, so the koi would vanish exactly where they look best. Rejected.
- **B. Pond canvas stays on top; koi are clipped by card rects (chosen).** Each frame, the rects of the card elements are measured (cached per scroll/resize) and koi cells inside them are skipped; surfacing lifts the clip for that koi's head. Works on any background and leaves the DOM alone.

## Constraints (carried over)

- `frontend/public/landing.html` stays a static page: inline CSS/JS, no libraries.
- Reduced motion: no pond, no profe, no finale (as today).
- The canvas never takes clicks; the CTA is never covered or blocked.
- Copy in Rioplatense Spanish with voseo.
- Existing Playwright project `landing` stays green; state mirrored on `<html data-profe>` (values may change: `koi`, `inflate`, `float`, `deflate`, `finale`) and `window.__pond`.

## Left to the builder

- Exact pixel maps for the head and the inflate/deflate morph (reuse `pair()`/`drawParts`).
- The bob/tilt physics (a damped spring toward the target is the expected shape).
- Which elements count as "cards" for clipping, as long as goal 5 holds.
- The new line copy for each spot (short; existing `data-spot-say` lines may be trimmed).
- Tests: update the profe tests for the new modes; add tests for "no Salir button", "typing line completes on click", "no `.pond-note`", and "koi cells are not drawn inside a card rect" (through a `window.__pond` hook).
