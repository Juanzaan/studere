# Landing

`frontend/public/landing.html` is the page served at `/` for signed-out visitors (rewrite in `proxy.ts`). It is one static HTML file with inline CSS and about 2 KB of plain JS, and it needs no framework, GSAP or third-party request. The fonts come from `public/fonts`.

## Direction: "the notebook with its sources"

- **One world with the app.** The colours are the app's light tokens from `app/globals.css`: paper `#F4EFE6`, sheet `#FBF8F2`, ink `#1F1A15`, rule `#E1D7C7`, marker `#EFC75F`, cited `#F6E9C4`. Only the closing band is dark.
- **The highlighter is the only ornament.** It is used as a fill behind text, never as a text colour.
- **Type:** Fraunces for display, with italic 500 for the highlighted phrase; Public Sans for body text. Space Mono is reserved for class minutes and file names.
- **The product is the illustration.** The frames are built like the app's UI (transcript, Stude, tabs). The tab and button labels must match the app: "Resumen IA", "Flashcards", "Mapa Mental", "Quiz", and "De nuevo / Difícil / Bien / Fácil".
- **Motion:** one hero moment. The answer lands, then the cited line and the answer highlight together. Other motion only responds to the user: the flashcard flip, the quiz states, the tab fade, and the hero minute chip replaying the highlight. With JS off or reduced motion the page shows its final state, and with JS off every panel is shown stacked.
- **Banned:** rotation, tape, grain, gradients, blur, stats strips, typing effects, loops, emoji icons, Spanglish ("trial", "transcript", "live").

## Copy that must stay true

- **Prices and limits:** USD 12 per month, a 7-day trial with no card, and up to 5 classes a day (the `generate` quota in `lib/server/rate-limit.ts`).
- **Audio length:** example recordings stay under the 30-minute audio maximum (`lib/constants.ts`).
- **Minute citations** exist only for audio or video (`transcriptTimed`). The page says this.
- **Privacy:** no third-party analytics; Studere does not train on classes; data lives in the browser. Anything about AI providers points to `/privacy` rather than promising retention terms.
- **Flashcards:** the "Fácil" interval is 7 days (`lib/constants.ts`).

## Checks before changing it

At 1440, 820 and 390 px, and with reduced motion and JS off, check that:

- no horizontal scroll appears;
- on a 390×844 screen the H1 comes first and the main CTA ends above 700 px;
- the page shows no console errors.

Regenerate `public/og.png` (1200×630) from the hero when the hero changes.
