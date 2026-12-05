# Changelog

All notable changes to the Studere project will be documented in this file.

## [Unreleased]

### Fixed
- **Materias.** Deleting a materia now also resets its classes' week and topic placement to `"ai"`, as merging does, so nothing placed by hand survives in "Sin materia". "Current semester first" now counts `anual` materias of this year, and `verano` ones in January and February, as current (`isCurrentSemester`); the sidebar uses the same rule. A normalizer test no longer leaves `TZ="undefined"` behind when `TZ` was unset.
- **Collapsed sidebar could not be opened again.** With the sidebar collapsed there was no way back: the rail now has an "Expandir menú" button under the logo. The collapse is a desktop choice, so the drawer on phones always opens full width, and the collapse button only shows on desktop.

### Changed
- **Classes live in IndexedDB, one database per account.** Sessions, quiz/flashcard history and per-item attempts move from localStorage (~5 MB for the whole site) to the signed-in account's IndexedDB database (`studere-<userId>`, `lib/db.ts`). At start `StorageGate` (`components/storage-gate.tsx`, around the app pages and `/dev/seed`) runs `hydrateStorage(userId)` (`lib/storage-hydrate.ts`), which loads everything into an in-memory cache (`lib/storage-cache.ts`), so `getSessions()` and the rest of `lib/storage.ts` keep their synchronous signatures; writes update the cache and go to the database in the background, each stamped with `updatedAt`, and deletes keep a tombstone. The first visit migrates this browser's old localStorage data into the account that signs in first, recorded as its owner (`studere.legacy-owner`): legacy data written later, by an old-version tab during a deploy or by that account's fallback mode, only ever goes to the same account. Keys are removed only after every record was written; a corrupt list stays where it is; re-running never duplicates; a class edited in an old tab replaces the migrated copy while that copy is unedited, and if both were edited the new copy stays and the old key is kept. Then the app asks the browser to keep the storage persistent. Where IndexedDB cannot open, or does not answer within 5 s (private windows, blocked storage), the app keeps working on localStorage as before. The quiz and flashcard history lose their 200-attempt cap. The library meter and the 80 % warning use the browser's own estimate (`navigator.storage.estimate()`), and a failed background save shows a toast. The dev seed writes through the storage API. Privacy policy: "localStorage" now reads "el almacenamiento de tu navegador" / "your browser's storage"; the promise is unchanged (data stays in the browser on the device).
- **Estadísticas.** Quizzes and reviews of deleted classes no longer count. Class time reads "6 h 30 min" instead of a bare number of minutes. "Mix de estudio" and the rainbow "Conceptos más frecuentes" are replaced by "Quiz por materia" (average per subject, weakest first) and "Conceptos que se repiten" (only concepts that come back in two or more classes). "Evolución de quiz" shows the average as a dashed line, and its points appear once the line has drawn. Each chart draws when it comes into view (a third of it on screen), so the ones below the fold are not finished before you reach them; a row reads left to right (the right-hand chart starts 70 ms later), lines take 550 ms, the ring 500 ms and bars 420 ms. The quiz dots, the average line and the bar labels fade in as their chart lands instead of popping. Charts stand still with reduced motion, do not replay when the data has not changed, and a skeleton of the same size holds their place while they load, so nothing jumps. The numbers come from `lib/analytics-summary.ts`, with tests.
- **Koi in the app.** Every page but the study screen has its own small pond, drawn like the landing's pixel koi: two calm asagi under a lily pad in the library, gold koi on Destacadas, a school on Próximos, black-and-white on Estadísticas, one big kohaku on Integraciones, pastel koi in the rain on sign-in, one lost koi on the 404. They swim under every card and line of text and only show in open water big enough for a whole fish: a koi is either a whole fish or not drawn. One that starts to go under the page fades out in 0.3 s and swims back to open water, and a page with no gap big enough for one shows none (no half-cut fish at card edges, no surfacing over rims). One to two on a phone, kept out of the thin side gutters. The variations live in one table (`lib/koi/pond-config.ts`); the engine (`lib/koi/pond-engine.ts`) loads after the first paint, steps about 30 times a second at about 0.3 ms a frame, and stops when the tab is hidden. The landing's "Pausar animaciones" switch is now in the app's top bar (and as the landing's pill on sign-in, the legal pages and the 404), sharing its key, so pausing on one side pauses both. Nothing loads with reduced motion.
- **App review pass.** Sign-in and sign-up put the form first on phones (wordmark and headline above it, the pitch below), lose the tape, the hard offset shadows and the "Trial" label, and fields are 16 px so iOS does not zoom. Lists say "clase" like the rest of the product ("Mis clases", "Buscar clases", "Destacadas"), the always-"Tú" Creador column is gone and the table text is a step bigger. On phones the top bar, filters, star buttons, session actions and footer links are 44 px targets, every field is 16 px, and the session tabs are one row that scrolls sideways instead of three wrapped rows. "Eliminar" is a quiet button at the end of the row until you hover it. The legal pages use the app's serif headings, the wordmark and full-contrast body text at 15 px; the 404 drops its eyebrow.
- **New landing.** `public/landing.html` replaces the dark `landing-prototype.html`. It uses the app's light paper/ink/marker tokens, shows the real output (a timed transcript and Stude citing the minute) in its final state without JS or with reduced motion, and puts the study materials in one frame with the app's own tab labels (stacked on phones, where the headline and CTA come first). GSAP, `public/vendor`, rotated cards, tape and the stats strip are gone; the page is ~45 KB with ~7 KB of JS. Adds canonical, Open Graph tags and `public/og.png`. Copy only claims what the privacy policy and quotas back. `/landing-prototype.html` 301s to `/`.
- **Living hero.** The landing hero is a dark board where a class transcript drifts across the whole background. Pass the cursor over it to highlight words; key terms fly into a flashcard deck you can flip, with the class minute on the back. Hidden extras: type "mate". Plain 2D canvas, pauses off-screen, still with reduced motion.
- **Koi that follow you.** Past the hero, a few pixel koi swim along as you scroll, under the cards and never over the text, the price or the buttons; now and then one surfaces through a card's edge, and they leave a faint wake. They come to the cursor, scatter when you click near them and eat the food you drop by clicking on empty space. Feed them enough and a second gold koi joins.
- **One switch pauses everything.** "Pausar animaciones", from the first screen, stops the hero, its demo, the aquarium, the koi and el profe, and is remembered.
- **El profe, a walkthrough and six endings.** El profe is the gold koi: stop scrolling and he inflates into a balloon head with a mortarboard, floats next to what is on screen and types one short line with no box; scroll again and he deflates into a koi right where he was. Scrolling very fast offers a 20-second walkthrough ("Mostrame" / "No, gracias"); it never moves the page unless you accept, and the wheel, a touch or Esc ends it. At the closing band the koi spell "Studere" and something carries it off: the whale by default, or sharks, a gold school, a deck of flashcards, a mate or a whale ride, depending on what you did on the page. The koi are bigger and livelier and no longer drift backwards when you scroll.
- **Lighter hero.** The dark pool behind the headline is CSS, the board drops to about 30 fps when nobody touches it, and phones get a smaller canvas.
- **Scroll story and aquarium.** The hero example now plays a real exchange with Stude. Sections rise in as you scroll, "De una clase" holds still while its four tabs go by, and the page sinks into an aquarium of what Studere believes and what people study. Koi turn into Stude, a flashcard or a book to present a section, then swim away.

### Added
- **Materias: the generate call places each class in its programme.** No extra AI call or charge: when the class's materia has topics, the composer and "Grabar audio" send them with the transcript (`topicPlacementRequest` in `lib/topic-placement.ts`): the class's week's topics when it has a week, every topic otherwise. `POST /api/generate-study-session` takes optional `topics` (`[{id, title, week?}]`, at most 80, ids up to 64 characters, titles up to 200, weeks whole numbers from 1 to 999; anything else is a 400 before the cache and the quota) and `pickWeek`. The topics go in the prompt as a JSON list of data, and the reply gains `topicIds` (only ids from the list sent, deduplicated, at most 2) and, with `pickWeek`, `weekIndex` (only the week of a topic sent); without topics both are stripped. The topics and `pickWeek` are part of the cache key, so the same transcript with another programme is not served ids from a cached reply. The client merges the reply with `applyTopicPlacement`: topics are written with `topicsPlacement: "ai"` unless the student placed them by hand (`"user"`, never changed); the week is taken from `weekIndex` only when the materia's weeks are undated and the week was not picked by hand, and dropped when it matches no week (with dated weeks the class date decides). The week must agree with the class's topics (`placementWeek`, in the route and in the merge): a `weekIndex` that holds none of them is replaced by the one week they share, or left unset when they share none or several. New classes are created with `topicsPlacement: "ai"`. A placed topic shows as "Visto" on the materia page. Privacy policy (ES and EN, section 3): the content sent to the AI provider now includes, when the class belongs to a materia with a programme, the titles of its topics; the wording is pending the owner's review with a lawyer.
- **Materias: import a programme, with a review screen.** "Cargá el programa" on an empty materia, and "Cargar programa" in the materia's menu, take a PDF, up to four photos, a CSV or text file, or pasted text (`components/materias/programme-import.tsx`). The browser reads it first (`lib/programme-input.ts`): text and CSV as text; photos downscaled to 1400 px JPEG; a PDF's text through PDF.js (`pdfjs-dist`, legacy build, loaded only when a PDF is chosen, with its worker bundled from `lib/pdf-worker.ts`), or, when its pages have little or no text (a scan), its first four pages rendered as downscaled images; Excel files get "Guardalo como CSV y subilo de nuevo". The new route `POST /api/import-programme` (`{text}` up to 40 000 characters, or `{images}`, up to 4 inline JPG/PNG/WEBP of 2.8 MB together, so the body stays under ~4 MB) asks the model for strict JSON (prompt and `validateProgramme` in `lib/server/programme.ts`: at most 30 weeks with increasing numbers, 12 topics a week, 60 bibliography items, 200-character strings, start dates kept only when they are real YYYY-MM-DD days). Results are cached for 24 h by content hash, not per user, so a programme already read is free for the next student; a cache miss is charged to the new `programme` quota (3 a day per user, 6 per IP, weight 2 on the global ceiling). The result opens in the programme editor to review; nothing is stored until "Guardar programa", which sets `programmeSource` (file name, kind, date). If it cannot be read, the editor opens empty with "No pudimos leerlo; armalo a mano o probá con otra foto". Replacing an existing programme asks first ("Esto reemplaza el programa actual"); `replaceProgramme` keeps a class in its week while that week id exists (an imported week keeps the id of the old week with the same number, a topic the id of the old topic with the same title) and drops topics that are gone; a class whose week is gone loses week and topics if the AI placed it, and stays "user" outside the programme ("Fuera de programa") if it was placed by hand. A class placed by hand without a week now stays in "Fuera de programa" whatever its date (`classWeek`); "Mover a…" marks the week (and the topics) `"user"` only when the student picked them from the lists, so a class moved into a materia without a programme still falls in its date's week once one is loaded. Photos and scanned pages are re-encoded smaller until together they fit the route's cap, and PDFs are read one at a time. `IMAGE_DATA_URL` and `MAX_IMAGE_BYTES` move to `lib/server/images.ts`. Privacy policy: a programme the student uploads is sent to the AI provider and its result cached by content hash.
- **Materias: the composer picks the materia, class date and week.** The free-text "Materia / curso" field is replaced, in the composer and in "Grabar audio", by a materia picker (`components/materias/class-placement-fields.tsx`): "Sin materia", this semester's materias first, earlier ones under "Otros semestres", and "Nueva materia…" inline (name only, created in the current semester; a name already used this semester picks that materia; Enter creates it without sending the class). A name typed there but not confirmed is created when the class is sent or the recording stops, and the class goes there; with the panel open and no name, sending or starting a recording is held with "Escribí el nombre de la materia o cancelá." "Fecha de la clase" starts on today's local day. When the materia has dated weeks, the week is filled from the date (`weekForDate`) and can be changed: keeping the suggestion leaves `weekPlacement: "ai"`, changing it makes it `"user"`, so the AI never moves it. Without dated weeks it reads "La semana se elige al generar". Every new class stores `materiaId` (`""` for "Sin materia"), so the subject resolver never guesses for it; `course` is the materia's name, and `talkedAbout` is the first sentence of the summary (headings and markdown dropped, at most 140 characters, `talkedAboutFrom` in `lib/sentences.ts`), left empty for a class with no notes and no transcript. The materia page's "Grabar clase" (`/dashboard?nueva=1&materia=<id>`) opens the composer, scrolled into view with the title focused and that materia chosen. Fields, the title included, are 16 px and 44 px tall on phones. Lists that read classes (`useStoredSessions`) also refresh after a materia-only write, so classes that resolve through a new or renamed materia regroup at once.
- **Materias: pages, sidebar section and library grouping.** `/materias` lists this semester's materias as cards (classes, "N de M temas vistos" with a bar) and folds earlier semesters; "Nueva materia" asks for a name and a semester (year + 1er/2do semestre, anual, verano). A name is taken only within its semester, so a course retaken in another semester is a new materia. A subject that already has classes in that semester is stored with them instead of appearing twice; a subject's classes from another semester stay where they were. Classes that carry only the subject text (no materia id) go to the materia with that name in their own semester (`lib/materia-resolve.ts`, applied by `getSessions()`), so a renamed or retaken materia does not catch later classes. A name already in use that semester links to that materia. `/materias/[id]` shows the weeks in order (`#semana-N` anchors), each with its topics and status chips (Visto, Sin clase, Próximo, Pendiente), its classes, and a menu with "No hubo clase"; then "Fuera de programa" for classes without a week, topics in no week and the bibliography. "Grabar clase" links to `/dashboard?nueva=1&materia=<id>`. "Armalo a mano" / "Editar programa" opens a hand editor for weeks (optional name and start day), topics and bibliography; "Cargá el programa" opens the programme import (see below). The header menu has "Renombrar", "Fusionar con…" and "Eliminar materia", whose dialog moves the classes to "Sin materia" by default; "Borrar también sus N clases" is a separate red option with a second confirmation. "Mover a…" on a class picks materia, week and topics by hand and marks both placements `"user"`. The sidebar gets a "Materias" section above "Recientes" (this semester's materias, "Ver todas", "+" for a new one; one folder icon in the collapsed rail); in the phone drawer, search, nav, Materias and Recientes scroll together so the footer stays on screen on short phones; on desktop the Recientes list shrinks and scrolls first, as before, and the rest scrolls only on windows too short for the nav and Materias. The library's "Por materia" pill (or `/library?agrupar=materia`) groups the list under each materia, "Sin materia" last. A class's header shows a chip "Física I · Semana 4" linking to its week. The materia pages use the library's pond. The demo seed adds dated programmes, statuses and bibliography for Álgebra Lineal and Base de Datos. `useMaterias()` (`src/shared/hooks`) returns null until storage is read and follows materia and class updates.
- **Materias: data model and grouping of existing classes.** New `Materia` type (`lib/materia-types.ts`: name, semester `{year, period: "1" | "2" | "anual" | "verano"}`, topics, weeks with optional local `startDate` and a `noClass` override, bibliography, programme source) and operations in `lib/materias.ts`: `getMaterias` / `getMateria`, `saveMateria`, `renameMateria` (keeps each class's `course` in sync), `deleteMateria` (classes go to "Sin materia", or are deleted with `deleteClasses`), `mergeMaterias` (classes move with week and topics cleared and placements back to `"ai"`; the source is tombstoned), `weekForDate`, `currentSemester` (January to July is the first) and `topicStatus` (visto / sin-clase / próximo / pendiente). Classes gain optional `materiaId`, `weekId`, `topicIds`, `classDate`, `talkedAbout`, `weekPlacement`, `topicsPlacement` and `deletedAt`. On read, a class without `materiaId` gets `course:<subject folded for case, accents and spaces>` ("Álgebra Lineal" and "algebra lineal" are one materia; no subject is "Sin materia", `""`) and a class without `classDate` gets the local day of `createdAt`; nothing is rewritten, so no class moves or is lost. The materia list is the stored materias plus a virtual one per subject (name and semester from its oldest class), stored the first time it is edited; current semester first, then by name. Materias are written through the same cache and IndexedDB store as classes (`studere.materias.v1` in localStorage fallback mode), and fallback-mode materias move into the account's database once IndexedDB opens, under the same owner rule as classes. Estadísticas groups "Distribución por materia" and "Quiz por materia" by materia and labels them with its name. Storage timestamps are now strictly increasing, so an edit in the same millisecond as the migration can no longer pass for unedited. No UI yet.
- **Exportar copia / Importar copia.** The library can download everything this account keeps in the browser as one JSON file (`lib/backup.ts`, `{version: 1, exportedAt, sessions, materias, attempts}`) and load it back on any browser: merged by id, the newer copy of each class wins and deletions are respected; the toast says "Se agregaron N clases, se actualizaron M".
- **Stable ids and per-item attempts.** Concepts, flashcards and quiz questions get an id derived from their text (`lib/item-ids.ts`, backfilled on read, so the same question has the same id in every class). The quiz and the flashcard deck now record one attempt per answered question or graded card (`saveItemAttempt` / `getItemAttempts`, no cap); the aggregate quiz and review history stays for Estadísticas.
- **Subscriptions with Polar.** Polar (polar.sh) sells the plan as merchant of record: cards, Apple Pay and Google Pay from any country, each buyer country's VAT, receipts, and payouts to Uruguay. New "Tu plan" page (`/billing`, linked in the sidebar) with trial days left, price, subscribe, and "Cambiar tarjeta, ver facturas o cancelar" (Polar's customer portal). The app stores no billing state: the plan is read from Polar by the Clerk user ID and cached five minutes (`lib/server/billing.ts`). Seven-day trial from sign-up, no card. After it, AI routes answer 402 `plan_required` and the app offers the plan page; saved classes stay available. If Polar cannot be reached, users are let through. Without `POLAR_ACCESS_TOKEN` and `POLAR_PRODUCT_ID` billing is off. Terms and Privacy name Polar Software, Inc. as reseller and the trial terms.
- **Stude cites the minute of the class.** Transcription keeps the provider's timed segments (shifted by each audio chunk's place in the recording) and the session stores them as ~20 s blocks with their real start. Stude receives the part of the transcript that matches the question with `[mm:ss]` times and is told to cite them; citations that match the class become chips that open the transcript on that block. Times the model invents stay plain text.
- **Studere's own identity.** A new animated logo: the wordmark gets a highlighter swipe and a hand-drawn wave that settles into an underline (replays on hover; plain CSS and SVG, so it renders from the server and stays still under reduced motion), an S tile for the collapsed sidebar, and the same mark as favicon (`app/icon.svg`, `app/apple-icon.png`) and in the landing. Eighteen icons drawn for the app (`components/brand/icons.tsx`) replace the generic ones in the sidebar, the session tabs, Stude, the AI buttons and the ways to load a class; each is a 1.7px ink line with one highlighter stroke. The unused `public/logo.png` is deleted.
- **Long recordings upload a quarter of the data, and survive a dropped connection.** Parts are encoded as 24 kbps Opus in Ogg in the browser (WebCodecs; `lib/ogg-opus.ts`, checked with ffmpeg's CRC check) instead of 16 kHz WAV: a 7-minute class went from ~13 MB to 1.3 MB, and a 30-minute class from 18 parts to 6, which also leaves most of the daily transcription quota (counted per part). Browsers without an Opus encoder keep the WAV parts. Each part is resampled on its own, so memory no longer holds the whole class at 16 kHz. A part that fails on the network, times out or gets a 500/502/504 is retried up to three times, after the browser is back online, with "Hubo un corte de conexión. Reintentando la parte 3 (1 de 3)...".
- **Storage meter and early warning.** The library shows how much of the browser's ~5 MB the classes use, and from 80 % the app warns once per visit with a link to the library, before saving starts to fail.
- **Undo a delete.** Deleting a session shows "Sesión eliminada" with "Deshacer" for 8 s, which puts it back as it was. The confirmation focuses "Cancelar" (Enter no longer deletes), Escape cancels, and the button says "Sí, eliminar".
- **Quiz retries reshuffle.** "Reiniciar y mezclar" changes the order of questions and options, so a retry tests the content, not "it was the B". After an answer, focus moves to the next question (or the result); answered options say "Correcta" and "Tu respuesta" in words, not only in colour.
- **Hard flashcards come back.** A card rated "De nuevo" comes back four cards later, one rated "Difícil" at the end of the deck; the deck is not complete until they are seen.
- **Mind map on a phone.** On a narrow screen all branches go to one side (half as wide); the map opens at a readable 70 % or fitted when that is legible, with -/+ and "fit" buttons, pinch zoom, and Ctrl + wheel on desktop.
- **Session from a photo of the whiteboard.** The composer takes an image; the browser downscales it to a 1600 px JPEG and `/api/read-board` reads it with the vision model into Markdown (formulas in LaTeX, `[ilegible]` for what it cannot read), which becomes the class text. Daily quota `board` (20 per user, 40 per IP).

### Fixed
- **Library search param.** `/library?q=` read `searchParams` synchronously, which Next 16 logs as an error on every visit; the page now awaits it.
- **Legal pages name the operator.** Privacy policy and Terms now name Juan Pablo Zanolli, Maldonado, as operator and data controller, with Maldonado courts for non-consumer matters, and AgentRouter as the gateway to the language model. The claim of a contractual ban on training is replaced by what can be backed (models whose providers state they do not train on API content), and the unregistered URCDP database number is removed. Contact email, transcription provider and payment processor are still placeholders.
- **From testing with student personas** (a high-school student sending board photos, a law student using only the keyboard, an engineering student on a phone):
  - Stude's chat fits the screen: full screen on phones, inside the window at 200 % zoom; the text box gets focus when it opens and keeps it after each answer (an effect that re-ran on every render pulled it out); tapping a minute on a phone folds the chat so the transcript shows; 16 px text box so iOS does not zoom.
  - Recording: the 30-minute limit is shown before and during recording and the recording stops there by itself; the screen stays on; leaving the page asks first; when transcription fails the recording can be downloaded instead of being lost. Recordings are titled "Grabación del 4/12, 01:57".
  - A .txt file and typed notes are both sent to the AI (the file was dropped when there were notes).
  - Errors from the browser ("Failed to fetch", "The source image could not be decoded.") are shown in Spanish with what to do next (`lib/friendly-error.ts`).
  - Numbers the app could not back up: photo and text sessions no longer show a duration ("5 min"), a timed recording shows its real length, readiness starts at 0 % instead of 33 %, and Insights counts the AI's concepts, not the local ones.
  - Task ids no longer collide for long session ids (one of three tasks was hidden).
  - The local fallback no longer cuts sentences at "art.", "inc.", "Dra." or before a number (`lib/sentences.ts`).
  - Flashcards: "Deck completo" only after every card was shown (going back from the first card counted as finishing); progress counts answers seen; swipe and arrow keys move between cards; rating keeps focus on the deck; rating buttons are 44 px on phones.
  - Markdown export keeps the summary's Markdown and lists quiz options; the CSV has a BOM, ";" and Spanish headers so Excel in Uruguay reads it.
  - The closed menu drawer can no longer take keyboard focus (`inert`); in the tutorial, Enter on "Saltar" skips and Tab stays in the card.
  - The greeting no longer causes a hydration error at night; the progress steps say "Leyendo la foto del pizarrón" for photos and scroll into view; inline Markdown no longer shows as asterisks in "Texto de la clase"; Stude's welcome skips tables and quotes.
  - Saved material is shown as saved: on read the app dropped flashcards it judged "similar" (a 120-card deck showed 12), true/false questions, quiz answers with short explanations, tasks under five words and short concept descriptions. Now only broken items go (no text, an answer index that points nowhere, an exact repeat), and nothing is logged per item.
  - Pages no longer freeze for seconds with a semester of classes: normalized sessions are reused while the stored data is unchanged (2.4-3.6 s down to 0.1-0.4 s with 57 sessions). Sessions are listed newest first.
  - Days in charts, "Hoy" and the streak are the student's local days; in Uruguay every bar was labelled one day early.
  - A save that fails because browser storage is full shows a toast wherever it happens (notes, bookmarks, quiz results), not only when creating a session.
  - Mis Notas keeps a draft as you type and has a "Guardar nota" button; a reload no longer loses the note.
  - Leaving focus mode pauses the Pomodoro instead of resetting it, and "Salir del modo foco" is shown during breaks too.
  - Search ignores accents and case ("arboles" finds "árboles") and the library also searches concepts and flashcards. The subject chart groups the rest as "Otras". Stat cards say what they count ("Duración de las clases", "Tarjetas repasadas", "Promedio en quiz").
  - Copy: voseo throughout ("Vos", "Escribí", "Explicá", "Destacar", "Probalo 7 días gratis"), "te quedan 9 de 10", the quota reset in local time, and no Ctrl+K or profile in the mobile tutorial.
- The transcript no longer invents speakers ("Profesor"/"Clase" alternating) or minutes (sentence number times 68 s); speech-to-text does not tell speakers apart, and only a timed transcription shows minutes (`transcriptTimed`).
- "Stude está pensando…" stayed on after the answer arrived in development and on any effect replay: the popup's mounted flag was never set back to true.
- Creating a session or chatting no longer waits forever when Clerk's script does not load: the token wait is capped at 5 s and the request goes ahead with the session cookie (`lib/session-token.ts`).
- Stude's welcome message no longer shows the summary's Markdown headings.

### Legal
- Whiteboard photos and their text are no longer cached on the server, as the privacy policy says; the policy now states how long other results are cached (24 h, 2 h, 1 h). The rule for minors is the same in the Terms and the Privacy Policy (supervision and authorization of a parent or guardian). The upload form says where the content goes, and the sidebar links Privacidad and Términos. English legal pages are marked `lang="en"` and dates read "4 de diciembre de 2026".
- Landing: removed the invented testimonials and usage numbers (hours transcribed, flashcards generated, "99% precisión") and the "78% de la clase" demo line; the stats strip now states facts about the product. The price reads "USD 12" (a bare "$" means pesos in Uruguay and Argentina) and the "no training" promise is about Studere itself, with a link to the privacy policy.
- Landing: fonts and GSAP are served from the site (`public/fonts`, `public/vendor`) instead of Google Fonts and jsDelivr, so a visit sends no request to a third party.
- Integrations are all marked "Próximamente" with no connect button; the old button marked an integration "Conectada" without connecting anything. Próximos no longer offers calendar buttons.
- Sign-up links the Terms and Privacy Policy it asks the user to accept.
- Recording and upload tell the user to ask the teacher's permission before recording a class.
- Server logs no longer include fragments of class content.
- Terms: right of withdrawal of five business days (Ley 17.250, art. 16), the buyer's own mandatory consumer rules (e.g. Argentina, EU) when more favourable, cancellation through the same channel, and consumers may claim at their domicile. Privacy: names the AI providers as still to be defined and requires a no-training contract, transfers rely on contractual clauses (Ley 18.331, art. 23), GDPR rights for EU residents, technical logs without content, URCDP registration number to be completed.

### Changed
- **Stack upgrade:** Next.js 14 to 16 (`middleware.ts` is now `proxy.ts`, route `params` are awaited), React 18 to 19, Clerk 6 to 7 (`<Show when="signed-in">` replaces `<SignedIn>`; the custom auth form keeps the classic `useSignIn`/`useSignUp` through `@clerk/nextjs/legacy` until it moves to the new signals API).
- **Tailwind 3 to 4:** the config moved into `app/globals.css` (`@theme inline`, so token utilities resolve the font and colour variables where they are used; a plain `@theme` silently dropped the app font to the system font), PostCSS uses `@tailwindcss/postcss`, and the default border colour is the paper border token. The app renders pixel-identical to before.
- **GSAP to Motion in the app:** `motion` (vanilla `animate`/`stagger`, hardware-accelerated transforms, interruptible) replaces `gsap` and `@gsap/react`; `useAnimations.ts` keeps the same hooks and adds `enter()`, which writes the start state before the first frame. The illustrations no longer float, sparkle or pulse forever. GSAP stays only in the static landing (`public/vendor`).
- **ESLint** (flat config with `eslint-config-next`, `npm run lint`, run in CI). It caught three hooks called after an early return in the flashcard viewer (an empty deck changed the hook order), a toast closing through a function declared after its effect, `Date.now()` and `Math.random()` during render (pomodoro restore, skeleton tab widths); all fixed. The unused `components/landing-page.tsx` is deleted.
- **Lighter pages:** Clerk is mounted only in the app and the auth pages (`app/(app)/layout.tsx`, new `app/(auth)` group; URLs unchanged), so the legal pages and the 404 load 137 kB of JavaScript instead of 188 kB (gzip). The app shell moved to `components/app-shell.tsx`; the first-visit tutorial loads only when it opens, and its storage helpers and sidebar button live in `components/tutorial-trigger.tsx`.
- **One chart library:** the two ECharts pilots (sessions and repasos, quiz evolution) are Recharts area charts; `echarts` and `echarts-for-react` are removed.
- The 404 page is a plain page in the app's own style instead of a black 3D "404" scene; three.js, React Three Fiber and drei are removed.
- **Interface polish pass** (break-ui, motion review, taste-skill, impeccable and design-engineering audits):
  - Library table keeps the star column on screen with long titles (fixed layout, truncation with the full title on hover); dashboard stats and quick actions fit at 320px. `/dev/seed?data=worst|empty|one|huge` loads stress fixtures (dev only).
  - Motion: one strong ease-out curve app-wide, no bounce or `scale(0)`; page entrances capped at 250ms and only the dashboard greeting animates; the confirm dialog runs its action before its exit; the flashcard flip is one interruptible timeline; progress bars animate `scaleX` instead of `width`; reduced motion keeps short fades instead of removing everything.
  - New motion where it explains something: a freshly generated pack reveals its sections once, the concepts column slides, quiz feedback colours fade in, the Stude chat opens from its button.
  - Every button gives press feedback (`scale: 0.97`, 150ms); hover-only actions (copy, bookmark) are visible on touch screens and on keyboard focus.
  - Keyboard focus is visible everywhere (41 controls removed the outline with no replacement); `c-ring` is a Tailwind colour and passes 3:1 in light mode.
  - Dark mode: badge text on green/red uses `c-surface` (was white at ~2:1); the mind map and chart fallbacks use theme tokens instead of a leftover slate palette.
  - Tutorial, toasts and the delete confirm use the shared button, border and colour tokens (no violet button, no one-sided bars, no hard-coded red); the composer no longer blanks out while creating.
  - Layout shift: pages no longer render "no sessions" before localStorage is read (`useStoredSessions` returns `null` first; tables and lists show placeholders the size of the content); Markdown shows its text laid out while the renderer loads (`lazy-md.tsx`) instead of a one-line "Cargando…"; the Fraunces italic is loaded so the wordmark does not swap; "Recientes" is always rendered.
  - Dashboard: the new-session form starts closed when there are classes (Grabar audio / Subir toggle it); the active panel tab uses the marker colour instead of violet; the quiz chart draws straight segments with a dot per attempt instead of a smoothed curve that invented dips.
  - Layout grid: every page shares one header (`PageHeader`: title and description on the page background, no card) and one 16px rhythm, so panel edges line up across pages; the top bar meets the sidebar on the same 52px line and reaches the window edge (the unused scrollbar gutter is gone in the app shell); the session page has equal gaps around its header and both columns, fills the window and its two panel headers share one 48px line; the dashboard's sessions table and the integrations grid are no longer cards inside a card; panel titles use one style (no uppercase chart titles); the library search icon shows again.
  - Polish pass: the mind map resizes with its panel (the chart instance came through a ref that `next/dynamic` drops, so the resize observer never ran), fills the available height and keeps every node inside the frame; the quiz progress is no longer a box inside the panel; analytics shows "—" instead of "0%" before any quiz and formats numbers as es-AR, with every stat value on one baseline; the empty library offers "Crear una sesión"; on phones "Abrir clase" stays on the course line in Próximos.
  - Choreography: every page uses one entrance (`usePageEntrance`, roles set with `data-enter`): the title leads (fade + 8px), description and actions follow 40ms later (4px), the body fades in as one block at 60ms, all settled by ~260ms. Rows, cards, filters and the sidebar no longer have their own staggered entrances, `<main>` no longer fades on top of the page, and switching session tabs is a 150ms fade with an instant scroll (no stagger, no smooth scroll on top). A freshly generated pack keeps its one-time section reveal, now with shrinking gaps.
  - Mind map: rewritten as a classic radial mind map in SVG instead of a force graph. The topic sits in the centre and its branches are balanced left and right; each branch has its own colour, the first level tapers from the topic, and labels sit on their branch line, so it is clear what connects to what. Space is reserved from each branch's leaf count, so labels never overlap. Hovering a concept keeps its path to the topic lit and dims the rest; clicking shows its description. Screen readers get the map as a nested list. On phones the map opens centred on the topic.
- Landing: copy without em dashes in prose and tooltips (labels and attributions keep them).
- **The API moved into the Next.js app; Azure is gone.** The seven Azure Functions are replaced by route handlers under `frontend/app/api/` (`generate-study-session`, `transcribe-audio`, `stude-chat`, `evaluate-exercise`, plus a new `usage`), with the logic in `frontend/lib/server/`. App and API now deploy as one project from `frontend/`. Prompts, the output normalizer and the quality gate with its enrichment pass are carried over unchanged; the three enrichment calls now run in parallel.
- **Any OpenAI-compatible model.** `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` select the provider (AgentRouter, DeepSeek, OpenRouter, OpenAI...) through plain `fetch`; `@azure/openai` is no longer used. If the provider rejects `response_format`, the call is retried once without it, and replies are parsed tolerantly (fences, surrounding prose, arrays).
- **Audio is chunked in the browser.** Files over 3.5 MB are decoded, resampled to 16 kHz mono and sent as ~100 s WAV chunks (multipart, ~3 MB each) to fit the ~4.5 MB serverless body cap. The server-side Blob Storage + FFmpeg pipeline is removed. Recordings are capped at 30 minutes. Transcription uses its own optional Whisper-compatible provider (`TRANSCRIBE_*`); without it the endpoint answers 503 and the UI asks for text.
- **Auth is the Clerk session on every API route** (`auth()` server-side); there is no longer a mode that serves unauthenticated requests when a key is missing.
- **Legal pages** name third-party AI providers and Upstash instead of Azure OpenAI.
- **The app now looks like the landing.** New tokens in `globals.css`: warm paper and ink in light mode, the landing's dark brown in dark mode, highlighter yellow as the accent, moss for success. Public Sans for UI, Fraunces for page titles and generated-content headings, Space Mono for labels (Inter dropped). Every text/background pair checked at ≥4.5:1.
- **Markdown renderer** (`md-renderer.tsx`) uses the tokens instead of hard-coded slate/violet, and drops the forced `text-sm leading-8` on paragraphs that made every summary double-spaced; a `compact` mode inherits size and color for sidebars, cards and chat.
- **Seed data is real class content** (`lib/seed-content.ts`): seven classes across four subjects with correct summaries, concepts, flashcards, quizzes, tasks and mind maps instead of "Propiedad 1" placeholders. The dashboard offers "Cargar clases de ejemplo" when there are no sessions.
- **Próximos** lists the pending tasks of each session instead of two hard-coded events.
- **Top bar:** the decorative "Stude" pill and the dead "Iniciar prueba" and notifications buttons are replaced by a chip with today's remaining generations (`GET /api/usage`); the dashboard "Trial" card became "Cupo de hoy" with the per-feature quota.
- Emojis removed from UI text (streak, pomodoro, seed page, offline tutor replies); gradient blobs and the looping pulse removed from empty states.

### Added
- **Daily AI quotas** (`frontend/lib/server/rate-limit.ts`): every AI call is charged against the Clerk user, the client IP and a global total, refused with 429 + `Retry-After` when any is spent. Counters live in Upstash Redis when configured (in-memory otherwise) and fail closed if the store is unreachable. Cache hits are not charged. Limits are overridable through `RATE_LIMIT_*`.
- **`GET /api/usage`**: enabled AI features and today's remaining quota for the signed-in user.
- **API unit tests** (`frontend/src/tests/unit/server/`): model client, JSON parsing, quotas (memory and Upstash), and every route with Clerk mocked.

### Removed
- `backend/` (Azure Functions), `frontend/netlify.toml`, `frontend/.env.example` (merged into `.env.local.example`), `lib/api-server-side.ts`, `lib/base64-worker.ts`.

### Fixed
- **`parseModelJson` on arrays:** a reply that is a JSON array of objects was parsed as its first object; the outermost bracket that opens first now wins.
- **Landing: hero highlight.** The marker band behind "los apuntes" (and the highlighted terms in the demo summary) covered only the lower half of the glyphs, so the dark text was half invisible on the dark background; it now spans the full x-height.
- **Landing: nav CTA contrast.** `#nav .navlinks > a` overrode the primary button's text color, leaving pale text on yellow.
- **Client-side "trial" removed.** AI was blocked once the saved sessions added up to 120 minutes of audio, counted in the browser; loading the sample classes locked it. The server quotas replace it (`TRIAL_MINUTES`, `isTrialExhausted`, `calculateTrialMinutesUsed` and their tests are gone).
- **Analytics charts:** monotone smoothing so curves no longer dip below 0 or above 100%, and legend colors now match their series.
- **Session page:** the concepts sidebar honors its drag-to-resize width (it was fixed at 192 px); below `md` it is hidden so the panel gets the full width; the header actions wrap; the active panel no longer shows a focus ring on first load.
- **Mobile:** the sidebar toggle sits in the top bar instead of floating over page titles.
- **Tailwind opacity modifiers on CSS-var colors** (`border-c-amber/20`, `bg-c-violet/90`…) generated no CSS; replaced with the `-soft`/`-border` tokens.
- **Landing: demo tabs** expose `role="tab"` / `aria-selected` and keep it in sync on click.

### Earlier unreleased

### Added
- **Legal pages** (`/terms`, `/privacy` + English versions at `/en/terms`, `/en/privacy`): Terms of Service (AI disclosure, arbitration-by-agreement with consumer rights preserved, billing clauses for the subscription model) and Privacy Policy (Uruguay Ley 18.331 / Decree 414/009, processors Clerk + Azure OpenAI + payment processor, ARCO rights, local-first storage) — both languages, public routes, linked from the landing footer. Drafts pending owner data (`[email]`, `[city]`, legal name, payment processor).
- **Integration framework** (`frontend/lib/integrations.ts`): registry-driven integrations (Google Calendar, Outlook, Drive/Dropbox, Slack/Discord, Chrome, Automatizaciones) with localStorage persistence (`studere.integrations.v1`) and an `INTEGRATIONS_UPDATED_EVENT` broadcast. `/integrations` now shows real connection states with Conectar/Desconectar CTAs instead of static "Próximamente" cards. Framework only — real OAuth per provider is pending owner keys. See issue #7 (PR #20).

### Changed
- **Storage write path** (PR #18): `upsertSession`/`patchSession`/`deleteSession` now operate on raw stored data instead of normalized snapshots, so a stale normalizer version can no longer clobber fields it does not know about. `getRawSessions()` added; the dashboard star toggle patches only `{ starred }`.
- **Data guards** (PR #18): `dayKey` returns `""` for invalid dates instead of `NaN`, `calculateStreak` ignores falsy day keys, and the normalizer backfills a missing `createdAt` — streak and calendar math no longer crash on legacy sessions.
- **E2E hydration wait:** the integrations spec clicks only after React hydration (`openShell`), fixing a class of flaky "click landed before listeners attached" failures caused by `gotoThroughHandshake` resolving on `domcontentloaded` while React mounts on `load`.

### Fixed
- **Stale docs audit:** AGENTS.md (issue queue, landing swap, CI path), CONTRIBUTING.md (E2E job re-enabled), README.md (Netlify instead of Vercel, route layout), CODING_STANDARDS.md (ECharts, test counts, license, auth), frontend/README.md and e2e/README.md (test counts, selectors, webServer) brought in sync with the code.

## [1.5.0] - 2026-08-07

### Added
- **E2E authentication via Clerk test login** (`frontend/e2e/auth.setup.ts`): a Playwright `setup` project signs in with `@clerk/testing` (`clerkSetup` + `setupClerkTestingToken` + `clerk.signIn()`) and saves the session to `playwright/.clerk/user.json`. Every browser project declares `dependencies: ['setup']` and reuses that `storageState`, so the suite runs signed-in without touching the sign-in form per spec. The saved state also marks the first-run tutorial as completed, which otherwise mounts a full-screen backdrop that swallows the specs' clicks.
- **`@clerk/testing` and `dotenv` as devDependencies**; `playwright.config.ts` loads `.env.local` explicitly (Playwright does not read it the way `next dev` does).
- **`.env.example` entries** for `E2E_CLERK_USER_EMAIL` and `CLERK_PUBLISHABLE_KEY`; `playwright/.clerk/` added to `.gitignore` so the saved session never reaches git.
- **`backend/local.settings.example.json`**: the README told contributors to copy this file and it did not exist, so the documented quickstart failed at step one. It carries the eight settings the Functions actually read, plus the two the runtime requires (`AzureWebJobsStorage`, `FUNCTIONS_WORKER_RUNTIME`), all with empty or local-emulator placeholders.
- **`E2E_CLERK_USER_EMAIL` in `frontend/.env.local.example`**, which had drifted from `.env.example` and left the Playwright suite's one required variable undocumented in the file contributors are told to copy.

### Changed
- **CI `e2e` job re-enabled** (`.github/workflows/ci.yml`): runs `--project=setup --project=chromium` on Node 20 after `Test & Build`, installs Chromium only, and uploads the Playwright report as an artifact. Clerk keys come from repo secrets.
- **Playwright base URL is now `http://127.0.0.1:3000`, not `localhost`.** On a dual-stack host `localhost` resolves to `::1` first, and over IPv6 the Next dev server accepts the connection and sends response headers but never flushes the body — every dynamic route hangs until the client gives up, while the server log reports `200 in 52ms`. The same request over IPv4 returns in ~1s. Spec `page.goto` calls are now relative so they inherit the base URL.
- **Test timeout raised to 90s and expect timeout to 15s.** The suite runs against `next dev`, so the first request to each route pays for an on-demand webpack compile (10–45s); the defaults turned that into spurious `page.goto` and `toHaveURL` failures under parallel load.
- **CI reporting and cost guards:** the `github` reporter is added alongside the HTML one under `CI`, so a failure is annotated on the diff instead of being buried in an artifact, and the `e2e` job carries `timeout-minutes: 30` — with `workers: 1` against `next dev` the job is slow by design, and without a cap a hung dev server would sit on GitHub's 360-minute default.

- **`@xyflow/react` dropped.** The mind map moved to ECharts and nothing imports xyflow any more; it was still in `dependencies`, pulling `@xyflow/system` and eight more packages into every install.

### Fixed
- **README accuracy.** The quickstart copied a backend settings file that did not exist; the stack listed React Flow instead of ECharts; there was no Node version floor even though Vitest 4 needs 20.12; and the security section claimed transcript, package and chat caches were all identity-keyed when only chat is — the other two are content-addressed, which is deliberate but is a different claim. The testing section now says the E2E job runs in CI, since it does.
- **Vacuous assertion in the E2E setup.** `auth.setup.ts` proved the sign-in had taken by waiting for `<main>` on `/dashboard`, but the page the middleware bounces an anonymous visitor to renders a `<main>` too — measured: anonymous hit on `/dashboard` yields `main=1`, user-menu=`0`. The check passed while signed out and would have saved a useless session file for the whole suite to inherit. It now asserts the URL is still `/dashboard` and that Clerk's `<UserButton>` is visible, which only mounts for a signed-in user.
- **Vacuous E2E tests: 88 `if (await X.isVisible())` guards removed across all 8 spec files.** Each one wrapped an entire test body, so when its selector matched nothing the body never ran and the test still reported green — one spec's only surviving assertion was `expect(true).toBe(true)`. The root cause was that the app has no `data-testid` attributes anywhere, so every `[data-testid="session-card"]`-style selector was dead; the composer specs compounded it by driving `/library` and looking for `input[name="title"]` / `textarea[name="transcript"]`, when the composer is on `/dashboard` and none of its fields carry a `name`. The file input and the "Con IA" switch are `sr-only`, which makes `isVisible()` false by construction and made those bodies unreachable no matter what else was fixed. All eight specs are rewritten against role, label and placeholder locators read off the real components, with backend calls stubbed through `page.route` (CORS headers plus the `OPTIONS` preflight, since the backend is a different origin) and every request body recorded — the composer builds a complete, plausible session from local heuristics when the network is dead, so asserting only on what rendered passes with the endpoint never called. The chromium project now runs 87 real tests. Three tests were dropped as unfixable rather than ported: two asserted a "Reintentar" button and an AI content-filter message that exist nowhere in the composer, and one asserted an "unsupported format" error the app never produces — `validateAudioFile` keys off size alone, and only for files already typed `audio/` or `video/`.
- **Stale E2E selectors** that had gone unnoticed while the suite was disabled: the profile control is now Clerk's `<UserButton>` (`Open user menu`), not the old `Perfil de usuario` button; the mind map is an ECharts graph (`#mindmap-container`), not ReactFlow (`.react-flow`); the mobile hamburger is matched by `aria-expanded` since its `aria-label` flips on open; and strict-mode violations in the library table headers, `dl`/`dt`/`dd` stat cards, library search input, and the empty-state assertion.

## [1.4.0] - 2026-08-06

### Added
- **Custom Clerk auth UI:** the sign-in/sign-up pages now use the studere-auth.html design ported to React (`components/auth/`: AuthShell, AuthCard, auth-fields, auth-errors) replacing the prebuilt Clerk `<SignIn/>`/`<SignUp/>`. Flows: signup with email code verification, login, Google OAuth, and full password reset (email code + new password). 18 Clerk error codes mapped to es-AR with fallback to Clerk's message.
- **`/sso-callback` route:** public OAuth return leg so Google redirects complete without being bounced by `auth.protect()`.
- **PR template** (`.github/pull_request_template.md`) with quality-gate checklist.

### Changed
- **Landing swap:** `/` now serves the fixed standalone landing (`public/landing-prototype.html`) via middleware rewrite for anonymous visitors, and redirects signed-in users to `/dashboard` (`middleware.ts`). The React landing is dead code kept as fallback. Landing CTAs point to the real `/sign-up` and `/sign-in` routes.
- **Auth middleware:** only `/sign-in`, `/sign-up` and `/sso-callback` are public; everything else stays behind `auth.protect()`.
- `CODING_STANDARDS.md` updated: auth is Clerk-based (no longer "no user auth / single-user").
- `netlify.toml` bumped to Node 20 (matching CI, Vitest 4 requires >= 20.12).

### Fixed
- **Landing demo bugs** (in `landing-prototype.html`): card collapse/jump during tab transitions, toggle overlapping the label, touch targets below 44px, value props hidden on mobile, low placeholder contrast (2.78:1 -> 4.91:1), 100dvh support, and 320-900px breakpoint handling (820 -> 900).
- **Hero demo pause:** the auto-cycling hero demo now pauses when out of viewport and restarts from the beginning when scrolled back.

## [1.3.0] - 2026-08-05

### Added
- **Trial enforcement:** AI features (transcription + generation) are now blocked once the 120-minute trial is used up — `isTrialExhausted` / `calculateTrialMinutesUsed` in `lib/session-utils.ts`, enforced in the session composer and the audio recorder with a "Trial finalizado" toast. Local-only creation (no AI) stays available. 10 unit tests.
- **CONTRIBUTING.md:** documented branch workflow, Conventional Commits, CHANGELOG policy (Keep a Changelog + semver) and the release process — see [issue #9](https://github.com/Juanzaan/studere/issues/9).

### Changed
- `FREE_PLAN_MINUTES` renamed to `TRIAL_MINUTES` (the app is trial-based, not free) and the dashboard "Plan gratuito" label now reads "Trial".
- **Branch protection hardened:** `main` now requires the `Test & Build (20.x)` status check to pass (strict, up-to-date branch) before merging — see [issue #11](https://github.com/Juanzaan/studere/issues/11).

## [1.2.0] - 2026-08-05

### Added
- **Study streak (real):** `calculateStreak` in `lib/session-utils.ts` — consecutive days with sessions (UTC); the streak stays alive until the end of the day (a session yesterday keeps it when today is empty). 8 unit tests.
- **AGENTS.md:** conventions for AI agents — commands, golden rules (typecheck + green suite before done), code conventions, git workflow.
- **GitHub issue templates:** form-based bug report and feature request.
- **Labels:** `ci`, `docs`, `chore`, `security` added to the default set.
- **Backend `.gitignore`** and Playwright artifact ignores (`test-results/`, `playwright-report/`).

### Fixed
- **Auth 401 on every backend request:** Clerk verification now uses `Clerk.verifyToken(token, { secretKey })` (the object-form `verifySession` call returned 401 in production).
- **Session data loss:** session IDs were derived from title + timestamp — two sessions with the same title created within the same millisecond overwrote each other. IDs now append a random suffix.
- **XSS vectors:** mind-map tooltip and exporters now escape user-provided text; `md-renderer` sanitizes `href` (blocks `javascript:`).
- **Hydration flash:** theme applied after mount with a mount-effect, matching the inline layout script.
- **Cross-tab session overwrite:** session detail only persists when its own props changed (600 ms guard) instead of clobbering other tabs' writes.
- **File-to-base64 hang:** the Web Worker path now has a 30 s timeout and terminates the worker on failure.
- **Quota failures surfaced:** storage-full errors now show a toast and abort navigation instead of silently losing the session.
- **Flashcard viewer side effects:** analytics/completion/progress moved out of the state updater into effects with dedupe refs (no double counting, no completion on backward wrap).
- **Dashboard streak:** replaced the fake `sessions.length / 2` formula with the real consecutive-days calculation.
- **README/CODING_STANDARDS:** stale test counts refreshed (320 unit tests · 15 suites · 9 E2E specs).

### Changed
- **Repository cleanup:** untracked `backend/node_modules` (~3500 files), personal AI tooling (`.claude`, `.claude-flow`, `.swarm`, `.windsurf`, `.mcp.json`, `.windsurfrules`, `frontend/.agents`, `frontend/.windsurf`), `preview-captures`, and Playwright `test-results/`. Obsolete capture scripts deleted. Files stay on disk locally.
- **CI now runs:** workflow moved from `frontend/.github/` (GitHub only reads the root) to `.github/workflows/`; passes Clerk env vars from repository secrets.
- **CI E2E job disabled** until specs get Clerk test-user auth — tracked in [issue #3](https://github.com/Juanzaan/studere/issues/3).
- **Issue tracker:** 10 backlog issues created covering the landing swap, E2E auth, git history cleanup, calendar/integrations placeholders, free-plan enforcement, CHANGELOG policy, and branch protection.

## [1.1.0] - 2026-07-25

### Added
- **Accessibility audit (Phase 1):** 11 components fixed — semantic `<table>` for session records, `role="img"` + `aria-label` on all Recharts charts, `role="progressbar"` on flashcards/quiz/dashboard progress, `aria-live="polite"` in StudeChat, `aria-pressed` on filter buttons, `aria-label` on sidebar landmark, `role="timer"` in audio recorder, `aria-label` on library search input, MindMap zoom controls, Upcoming calendar links, Topbar buttons
- **Semantic stat cards:** Dashboard and Analytics stat cards converted to `<dl>` / `<dt>` / `<dd>` for screen reader compatibility
- **CSS variable migration:** ErrorBoundary and SkipLinks migrated from hardcoded slate/violet colors to CSS variables (`--c-bg`, `--c-surface`, `--c-text`, `--c-blue`)
- **WCAG AA color contrast:** Fixed 5 failing combinations — muted text on light bg (4.44→4.63:1), teal on white (3.74→4.51:1), amber on white (3.19→4.50:1), white-on-blue button in dark mode (3.71→4.64:1), skeleton checkmark white-on-teal (1.89→4.5:1)
- **Skeleton screens:** `SessionSkeleton` component for AI generation loading states (transcribing/generating/idle phases)
- **Mobile responsiveness:**
  - Sidebar hamburger menu with drawer overlay for narrow viewports
  - Topbar layout stack with compact title and touch targets
  - Library session table: column collapse → card layout on mobile, horizontal scroll for wide tables
  - Analytics charts: stack vertically on mobile, smaller header typography
  - Upcoming page: calendar buttons stack below events
- **E2E critical flow tests:** 21 tests across 11 flows — navigation, theme toggle, session table, library filters, session detail panels, StudeChat, mobile hamburger, search, integrations, upcoming, dark mode persistence
- **Unit tests:**
  - `SessionSkeleton`: 13 tests covering render modes (transcribing/generating/idle), accessibility, responsive, progress phases
  - `TutorialOverlay`: 22 tests covering keyboard navigation (ArrowRight/Left/Escape), blocking vs click-through behavior, `aria-modal` toggles, mobile target overrides, `aria-live` announcements, `TutorialTrigger` reset, center step defaults
  - `SessionComposerCard`: 16 tests covering idle render, form validation, AI toggle, submit without/with AI, transcribe→generate flow, error handling (transcribe fail stops flow, generate fail falls back gracefully), `onCreated` callback, audio file upload, URL mode inputs
- **Interactive guided tour:** `TutorialOverlay` with spotlight, character animation, mobile target/placement overrides, safety guard for off-screen targets, keyboard navigation, localStorage persistence
- **Empty states (Phase 5):** `IllustrationScene` component with themed illustrations (dashboard, library, search, starred, upcoming, integrations) and contextual messages for each section of the app
- **Unified animation system (Phases 1-5):**
  - Phase 1: Foundation — `useFadeInStagger` hook with configurable stagger, duration, scale, easing
  - Phase 2: Dashboard + Library stagger entry animations with Apple/Framer-style scale (0.96→1) + fade + smooth cubic-bezier
  - Phase 3: Session Detail panel transitions with a11y `prefers-reduced-motion` support
  - Phase 4: Recharts mount-only entrance animations with configurable delay and duration
  - Phase 5: Empty states with illustration + animation

### Fixed
- **Color contrast WCAG AA:** 5 failing combinations fixed — muted, teal, amber, dark blue, skeleton checkmark
- **ErrorBoundary colors:** Hardcoded slate/violet → CSS variables for automatic dark mode support
- **SkipLinks colors:** Hardcoded violet → CSS variables
- **Stat cards non-semantic:** `<dl>` / `<dt>` / `<dd>` for screen readers
- **SessionRecordsTable layout:** CSS grid divs → semantic `<table>` with `<thead>`, `<tbody>`, `<th scope="col">`, `<td>`
- **Recharts accessibility:** All 5 chart containers (sessions, pie, quiz, concepts, mix) have `role="img"` + `aria-label`
- **Progress bars accessibility:** Flashcard, Quiz, Dashboard plan have `role="progressbar"` + `aria-valuenow/min/max`
- **StudeChat message announcements:** `aria-live="polite"` on message container, `role="status"` on thinking indicator
- **Filter buttons state:** `aria-pressed` on Dashboard and Library filter buttons
- **Sidebar landmark:** `aria-label="Navegación principal"` on `<aside>`
- **AudioRecorder timer:** `role="timer"` with `aria-label` during recording
- **Library search input:** Added `aria-label`
- **MindMap zoom controls:** MutationObserver adds `aria-label` to ReactFlow zoom buttons
- **Topbar buttons:** `aria-label` on "Iniciar prueba gratuita" button
- **Upcoming calendar links:** Distinctive `aria-label` for Google Calendar vs Outlook
- **Tutorial ArrowRight on last step:** Was no-op, now completes the tutorial
- **Skeleton step-1 done logic:** Fixed progress bar phase tracking
- **Build artifacts tracking:** Removed `.next-dev/` and `tsconfig.tsbuildinfo` from git tracking
- **Button collisions:** Removed duplicate sidebar collapse button, fixed cramped footer, mobile topbar overlaps

### Refactored
- **Integrations page:** Complete restyle with unified animation patterns
- **MindMapCanvas:** Replaced hardcoded slate colors with CSS variables (`--c-muted`, `--c-border`)
- **Quiz/Flashcard legacy classes:** `text-slate-*` → `text-c-muted` and `bg-slate-*` → `bg-c-surface-2`

## [1.0.0] - 2025-04-28

### Added
- Complete AI-powered study assistant with transcription, summarization, and quiz generation
- Dual audio processing pipeline (client-side for <24MB, server-side with FFmpeg for larger files)
- Interactive study tools: flashcards, quizzes, mind maps, and action items
- AI tutor chat (Stude) with contextual session awareness
- Exercise evaluation with detailed feedback
- Study analytics dashboard with visualizations
- Export functionality (PDF, Markdown, CSV)
- Dark mode support throughout the application
- Pomodoro timer with focus mode
- Comprehensive E2E test suite (39 tests)
- Error boundaries for graceful failure handling

### Fixed
- Audio routing crash — files now correctly routed to server-side before browser decoding
- ProcessAudio disk leak — temporary files properly cleaned up
- LocalStorage quota handling with safeSetItem utility
- SHA-256 cache keys for consistent backend caching
- Granular error boundaries to prevent full page crashes

### Refactored
- Session detail component split from 684 to 348 lines with extracted panels
- GSAP animations centralized in reusable hooks (128 lines removed)
- Audio pipeline optimized with proper AbortController timeouts
- Backend logging cleaned (removed redundant console.log statements)

## [0.9.0] - 2025-04-15

### Added
- Server-side audio processing for large files (>24MB)
- Azure Blob Storage integration for audio chunk uploads
- HealthCheck endpoint with cache statistics
- Rate limiting and circuit breaker patterns

### Fixed
- CORS handling for production deployments
- Memory leaks in audio processing functions
- Safari compatibility issues with MediaRecorder

## [0.8.0] - 2025-04-01

### Added
- Initial client-side audio chunking with Web Audio API
- Whisper transcription integration
- Study session generation with GPT-4o-mini
- Basic flashcard and quiz viewers

### Changed
- Migrated from Zustand to localStorage for session persistence
- Optimized bundle size (reduced from 1.2MB to 890KB)

## [0.1.0] - 2025-03-15

### Added
- Initial project setup with Next.js 14 and Azure Functions
- Basic session creation and management
- File upload and transcription prototype
- TailwindCSS design system

---

## Portfolio Note

This project is portfolio-ready as of July 25, 2026.
- All known bugs resolved
- TypeScript strict mode passing
- Unit tests: 311 passing (14 test files)
- E2E tests: 21 critical-flow tests + 8 suite files passing
- Code quality: No console.log in production, CSS variables only
- Accessibility: WCAG AA contrast, semantic HTML, aria roles, keyboard navigation
- Responsive: Mobile-adaptive layout across all pages
