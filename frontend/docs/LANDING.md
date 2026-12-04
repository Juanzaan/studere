# Landing

`frontend/public/landing.html` is the page served at `/` for signed-out visitors (rewrite in `proxy.ts`). It is one static HTML file with inline CSS and about 7 KB of plain JS, and it needs no framework, GSAP or third-party request. The fonts come from `public/fonts`.

## Direction: "the notebook with its sources"

- **One world with the app.** The colours are the app's light tokens from `app/globals.css`: paper `#F4EFE6`, sheet `#FBF8F2`, ink `#1F1A15`, rule `#E1D7C7`, marker `#EFC75F`, cited `#F6E9C4`. Only the hero board and the closing band are dark.
- **The highlighter is the only ornament.** It is used as a fill behind text, never as a text colour.
- **Type:** Fraunces for display, with italic 500 for the highlighted phrase; Public Sans for body text. Space Mono is reserved for class minutes and file names.
- **The product is the illustration.** The frames are built like the app's UI (transcript, Stude, tabs). The tab and button labels must match the app: "Resumen IA", "Flashcards", "Mapa Mental", "Quiz", and "De nuevo / Difícil / Bien / Fácil".
- **Living board (hero):** the hero is a dark board (`#1A1714`) with a CSS dot grid. A 2D canvas draws the transcript of a real class (biology, with minute stamps) drifting across the whole hero in slow rows; it is only dimmed behind the headline, never fenced off. The cursor (or a finger on touch) is a highlighter: words light up in marker yellow and fade. Highlighting one of the 8 key terms sends it flying into the flashcard deck under the CTAs; the card flips to show the definition and the class minute (`Clase, 12:40`), and at 8 of 8 the deck says "Mazo completo". Easter eggs: typing "mate" serves a mate, and the console greets people who read the source. The canvas pauses off-screen or when the tab is hidden, draws one still frame with reduced motion, and shows only the dot grid with JS off. The code is the "Living board" block in the inline script. The terms and minutes are example content and must stay consistent with the product frame (mitocondria at 12:40).
- **Pond (below the hero):** once the hero is mostly out of view, 3 pixel koi (2 on phones) swim down from the top and keep you company on a fixed canvas that never takes clicks. They wander anywhere in the viewport, circle the cursor when it is near, drift with the scroll and swim back. A click on empty paper drops food (they race for it) and a click near them scatters them. Easter eggs: after 7 bites a gold koi appears, and the toasts after 3 and 12 bites. A pill at the bottom right hides them, remembered in `localStorage` (`studere-peces`). Not shown with reduced motion or JS off. The code is the "Pond" script at the end of the page.
- **Shapeshift:** sections with `data-koi` (`card`, `tutor`, `book`) and `data-koi-say` get one visit each: the nearest koi swims to a side gutter, its pixels travel into that shape (the "S" badge of Stude, a flashcard, a book), it says its line in a bubble, turns back into a koi and swims to the other side. One at a time, alternating sides. The shapes are pixel maps in `SHAPES`.
- **Hero frame demo:** the example frame plays itself in a loop: the class plays line by line ("Grabando"), a question types in, Stude answers word by word, the cited line lights up and the minute chip plays. Two exchanges alternate (12:40 and 12:58). Screen readers get one static description instead of the moving text. Off with reduced motion.
- **Scroll story:** below-the-fold headings and frames rise in. On screens at least 1001×820, "De una clase" pins for four screens and its tabs advance with the scroll (the bar under the tabs is the progress; tabs still work by click and keyboard). Then the page sinks into the aquarium (`#acuario`): dark water, three statements of why Studere exists that change per screen, and words drifting by: what we believe (italic, with a short line on hover) and things people study. Reduced motion shows the three statements stacked with no pinning.
- **Other motion:** one hero moment, in which the answer lands and the cited line and the answer highlight together. Everything else only responds to the user: the flashcard flip, the quiz states, the tab fade, and the hero minute chip replaying the highlight.
- **Banned:** rotation, tape, grain, gradients, blur, stats strips, typing effects, looping decoration outside the hero board, emoji icons, Spanglish ("trial", "transcript", "live").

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
