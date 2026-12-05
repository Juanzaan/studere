# Studere — Coding Standards & Architecture Guide

**Project:** Studere - AI-Powered Study Assistant  
**Updated:** 2026-12-03  
**Maintainer:** [@Juanzaan](https://github.com/Juanzaan)

---

## 1. PROJECT OVERVIEW

**Studere** is an educational platform that transforms class recordings and notes into interactive study materials using AI. Students can:
- Upload audio/video recordings or paste text/URLs
- Get automatic transcription (any Whisper-compatible API)
- Generate comprehensive study packages: summaries, flashcards, quizzes, mind maps, action items
- Chat with an AI tutor (Stude) for contextual help
- Practice with exercises and get AI-powered feedback
- Export materials to PDF/Markdown/CSV

**Target users:** University and high-school students reviewing post-class content.

**Current state:** Production-ready MVP with accessibility audit completed, mobile responsiveness, and comprehensive test suite.

---

## 2. TECH STACK

### Frontend
- **Framework:** Next.js 16 (App Router; `proxy.ts` replaces `middleware.ts`)
- **Language:** TypeScript 5.5.4 (strict mode)
- **UI:** React 19, Tailwind CSS 4 (design tokens live in `app/globals.css` under `@theme inline`)
- **Animations:** Motion 14 (`motion`, vanilla `animate`/`stagger` through `src/shared/hooks/useAnimations.ts`); the static landing (`public/landing.html`) uses CSS transitions plus ~70 KB of plain JS (the pause switch, the transcript hero, the scroll story, and the koi pond with el profe, the walkthrough and the finale; no libraries); the app pages have their own koi pond, a vanilla canvas module in `lib/koi/` mounted by `components/koi-pond.tsx`, with one variation per route in `lib/koi/pond-config.ts`
- **Visualizations:** SVG mind map (no library), Recharts 3.8 (analytics, Stude charts), KaTeX
- **Testing:** Vitest (399 tests, 21 suites), Playwright (9 E2E specs)

### API (same Next.js app)
- **Runtime:** Next.js route handlers in `app/api/*` (Node runtime)
- **AI:** any OpenAI-compatible chat API (`lib/server/ai.ts`, plain `fetch`); optional Whisper-compatible transcription (`lib/server/transcribe.ts`)
- **Quotas:** daily per-user / per-IP / global counters (`lib/server/rate-limit.ts`), Upstash Redis in production
- **Caching:** in-process TTL map keyed by SHA-256 (`lib/server/cache.ts`)

### Infrastructure
- **Deploy:** one Next.js project (Vercel or any Node host), root `frontend/`

---

## 3. CODING CONVENTIONS---

## 3. CODING CONVENTIONS

### Naming
- **Files:** kebab-case (`session-detail.tsx`)
- **Components:** PascalCase (`SessionDetail`)
- **Functions/Variables:** camelCase (`transcribeAudio`)
- **Constants:** UPPER_SNAKE_CASE (`MAX_AUDIO_SIZE_MB`)
- **Types:** PascalCase (`StudySession`)

### Frontend Structure
```
frontend/
├── app/                  # Next.js routes
├── components/           # React components
├── lib/                  # Utilities, API client, storage
│   └── server/           # Server-only: model client, prompts, quotas, cache
├── src/
│   ├── domains/         # Domain-specific modules
│   ├── shared/          # Shared hooks & utilities (useAnimations, useFadeInStagger)
│   └── tests/           # 21 test files, 399 tests (unit/server/ covers the API)
└── e2e/                 # 9 Playwright spec files
```

### API Structure
```
frontend/app/api/
├── generate-study-session/  # Study package generation + quality gate
├── transcribe-audio/        # One multipart audio chunk → text
├── read-board/              # Board photo → Markdown text
├── import-programme/        # Course programme → weeks, topics, bibliography
├── stude-chat/              # AI tutor
├── evaluate-exercise/       # Exercise grading
└── usage/                   # Enabled features + remaining quota
```

---

## 4. ARCHITECTURE PATTERNS

### Client-API Communication
- **Protocol:** same-origin REST (`/api/*`), Clerk session cookie
- **Format:** JSON request/response; audio chunks as multipart
- **Error Handling:** Consistent `{ error: string }` format (Spanish, user-facing); 429 + `Retry-After` when a quota is spent
- **Caching:** in-process TTL cache (1-24 hours); cache hits are not charged against quota

### Audio Processing Pipeline
- **≤3.5 MB:** file sent as-is
- **Larger:** decoded in the browser and split into parts, each resampled to mono on its own: ~5 min of 24 kbps Opus in Ogg (~0.9 MB, WebCodecs `AudioEncoder`, `lib/ogg-opus.ts`), or ~100 s of 16 kHz WAV (~3 MB) where the browser cannot encode Opus; all under the ~4.5 MB serverless body cap. Parts are transcribed in order; a dropped connection or a 500/502/504 retries that part (three times, waiting for the browser to be back online), a 4xx or a spent quota does not
- **Limits:** 30 minutes of audio, 200 MB file

### State Management
- **Storage:** IndexedDB per Clerk user (`lib/db.ts`), loaded into an in-memory cache by `hydrateStorage` (`lib/storage-hydrate.ts`, run by `components/storage-gate.tsx`) so `lib/storage.ts` stays synchronous and writes through; localStorage fallback when IndexedDB cannot open. Backups in `lib/backup.ts`
- **Materias:** types in `lib/materia-types.ts`, operations in `lib/materias.ts` (stored materias plus virtual ones derived from each class's `materiaId`, backfilled on read from `course`); persisted through `lib/storage.ts` (`writeMaterias`, `removeMateria`)
- **Auth:** Clerk (custom UI in components/auth/, sign-in/sign-up public routes; API routes call `auth()` from `@clerk/nextjs/server`)
- **Emit SESSIONS_UPDATED_EVENT / MATERIAS_UPDATED_EVENT / INTEGRATIONS_UPDATED_EVENT** after storage changes (the storage functions emit them)

### AI Integration
- **Provider:** configurable via `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` (e.g. AgentRouter + `deepseek-v4.1-flash`)
- **JSON:** `response_format: json_object` when supported, plus tolerant parsing (`parseModelJson`)
- **Timeouts:** 90 s for generation, 45 s per enrichment step, 50 s for chat/grading, 55 s per audio chunk

---

## 5. KEY RULES

### ALWAYS DO
1. Read before editing — understand context first
2. Preserve existing patterns — match surrounding code style
3. Use existing utilities — check `lib/`, `shared/` before creating new helpers
4. Test critical paths — audio, AI generation, storage
5. Update types — modify `lib/types.ts` when changing data structures
6. Handle SSR — check `typeof window !== "undefined"`
7. Validate inputs — explicit checks at the top of each API route, TypeScript everywhere
8. Log errors — `console.error("[route-name]", error)` in API routes; user-facing messages stay generic
9. Cache AI responses — use `cache.get()/set()`
10. Respect limits — Audio 200MB max, Transcript 200k chars
11. **Use CSS variables** — never hardcode colors (use `--c-text`, `--c-bg`, `--c-surface`, etc.)
12. **Check contrast** — all new color combinations must pass WCAG AA (≥4.5:1 for text, ≥3:1 for large text)
13. **Add aria-labels** — every interactive element without visible text needs `aria-label`
14. **Test mobile first** — check 375px viewport before implementing desktop layout
15. **Wrap `useFadeInStagger`** — use the shared hook for component entry animations

### NEVER DO
1. Don't break API contracts — frontend expects specific response shapes
2. Don't add dependencies without asking — packages are optimized
3. Don't remove error handling — all API calls must have try-catch
4. Don't disable strict mode — keep `strict: true`
5. Don't hardcode API keys — use environment variables
6. Don't break dark mode — test both light/dark
7. Don't repeat logic — search before creating new utilities
8. Don't use module-level mutable singletons — use React state/refs
9. Don't write localStorage without quota handling — use `canUseStorage()`
10. Don't use decodeAudioData() for routing — check size/duration first
11. Don't hardcode colors — use CSS variables from globals.css
12. Don't skip mobile breakpoints — all layouts must work at 375px
13. Don't ignore `prefers-reduced-motion` — check `prefersReducedMotion()` before any movement
14. Don't use `<div>` for tabular data — use semantic `<table>` with `<th>`/`<td>`

---

## 6. DESIGN SYSTEM

### Colors
Use CSS variables (defined in `globals.css`). The app shares the landing's identity: warm paper and ink in light mode, the landing's dark brown in dark mode, a highlighter-yellow accent.
- `--c-bg`, `--c-surface`, `--c-surface-2`, `--c-text`, `--c-muted`
- `--c-blue` (primary accent: ink in light, marker yellow in dark; the name is historical), `--c-on-blue` (text on it), `--c-teal` (success), `--c-violet` (secondary), `--c-amber` (warnings)
- `--c-red`, `--c-green`, `--c-border`, `--c-ring`
- Every color has `-soft` / `-border` variants for tinted backgrounds.

Text on the primary accent uses `text-c-on-blue`, never `text-white` (white on yellow fails in dark mode). Tailwind 4 opacity modifiers (`bg-c-blue/20`) work on these vars through `color-mix`, but prefer the `-soft` variants, which are tuned for contrast in both modes. Each text/background pair passes WCAG AA (≥4.5:1) in both modes.

### Fonts
`font-sans` = Public Sans (UI), `font-serif` = Fraunces (page titles, headings in generated content), `font-mono` = Space Mono (small uppercase labels). Same three as the landing.

### Typography Scale
- **10px** — labels, badges, timestamps
- **11px** — secondary text, table cells
- **12px** — body, nav items
- **13px** — primary body text
- **14px** — card titles, headers
- **16px** — page titles
- **22px** — hero headings

### Spacing
Use only: 4, 8, 10, 12, 14, 16, 20, 24px

### Border Radius
- **6px** — buttons/badges
- **8px** — inputs/items
- **10px** — cards
- **12px** — panels
- **20px** — pills

### Logo and icons
- The logo lives in `frontend/components/brand/studere-logo.tsx`: `StudereWordmark` (the word with a highlighter swipe and a wave that settles into an underline, CSS and SVG only, still under reduced motion) and `StudereMark` (the S tile, also `app/icon.svg`). Brand colours: `--c-marker`, `--c-brand-*`.
- Things that carry the product's identity (navigation, session tabs, Stude, the AI mark, recording and uploading) use Studere's own icons from `frontend/components/brand/icons.tsx`: 24px grid, 1.7px round line in `currentColor`, one highlighter stroke in `--c-icon-accent`. Same props as lucide (size with `className`).
- Universal controls (close, chevrons, check, spinner, menu, search) stay on `lucide-react`.

---

## 7. ANIMATION STANDARDS

### Shared Hook: `useFadeInStagger`
All component entry animations should use `useFadeInStagger` from `src/shared/hooks/useAnimations.ts`:

```typescript
const { scope, enter } = useFadeInStagger({
  stagger: 0.08,          // delay between each element (seconds)
  duration: 0.5,          // animation duration (seconds)
  scale: 0.96,            // initial scale (0.96→1 for Apple-style feel)
  ease: "power2.out"      // easing function
  // OR use the custom cubic-bezier for smoother feel:
  // ease: "cubic-bezier(0.22, 1, 0.36, 1)"
});
```

- Always respect `prefers-reduced-motion` (hook handles this automatically)
- Duration: 500-600ms for fluid feel (not the default 300ms)
- Scale: 0.95-0.96 → 1 combined with fade for "zoom-in" sensation

---

## 8. ACCESSIBILITY STANDARDS

### Mandatory for every component
1. **Semantic HTML** — use `<nav>`, `<main>`, `<aside>`, `<button>`, `<table>`, `<dl>`, etc.
2. **Color contrast** — all text/background combos ≥4.5:1 (AA)
3. **ARIA labels** — `aria-label` on all icon-only buttons
4. **Focus indicators** — visible focus rings (Tailwind's `focus-visible:ring-2`)
5. **Keyboard navigation** — all interactive elements reachable by Tab
6. `aria-pressed` — toggle buttons (filters, theme) must indicate state
7. `aria-live` — dynamic content regions (chat messages, loading states)
8. `role="progressbar"` — progress indicators with `aria-valuenow/min/max`
9. `role="img" + aria-label` — chart containers (Recharts)
10. `prefers-reduced-motion` — all Motion animations must respect this

### Testing a11y
- Run `npx playwright test accessibility-audit --project=chromium`
- Verify keyboard nav: Tab through all interactive elements
- Check contrast with browser DevTools

---

## 9. PERFORMANCE TARGETS

| Metric | Current | Target |
|--------|---------|--------|
| Bundle size | <1 MB | <1 MB |
| First Contentful Paint | 1.4s | <2s |
| API latency (excl. model) | 2s | <3s |
| Error rate | 0.5% | <1% |

---

## 10. TESTING

### Unit Tests (Vitest — 373 tests, 18 files)
- **SessionSkeleton:** 13 tests — render modes (transcribing/generating/idle), a11y, responsive, progress phases
- **TutorialOverlay:** 22 tests — keyboard nav, blocking, aria-modal, mobile, aria-live, persistence
- **SessionComposerCard:** 16 tests — form validation, AI toggle, submit flows, error handling, callbacks; 12 more on the real storage for the materia picker, class date and week (`components/session-composer-card.test.tsx`)
- **Integrations:** 18 tests — connect/disconnect, persistence, SSR without storage
- **Legal content:** 4 tests — ES/EN parity, required disclosures present
- **Storage:** read/write, IndexedDB hydration and legacy migration, localStorage fallback, backup merge
- **Audio chunker:** Chunk size, format, edge cases
- **Session normalizer:** Data transformation, version migration, field defaults
- **API client:** Request building, error handling, timeout
- **Local storage guard:** Quota detection, safe fallbacks

### E2E Tests (Playwright — 9 spec files)
- **Critical flows (92 tests across Chromium):** Navigation, theme toggle, session table, library filters, session detail panels, StudeChat, mobile hamburger, search, integrations, upcoming, dark persistence
- **Audio transcription flow**
- **AI generation flow**
- **Flashcard spaced repetition**
- **Quiz interaction**
- **Session detail views**
- **Session CRUD flow**

**Target:** 90%+ critical flow coverage

---

## 11. MOBILE RESPONSIVENESS

### Breakpoints
- **375px** — minimum supported (iPhone SE)
- **640px** — sm (large phones)
- **768px** — md (tablets)
- **1024px** — lg (desktop)

### Rules
- Sidebar collapses to hamburger drawer below 768px
- Session table converts to horizontal scroll on <768px
- Analytics charts stack vertically on mobile
- Topbar collapses to compact layout (icon + title)
- All touch targets ≥44x44px
- Tutorial overlay uses `mobileTarget`/`mobilePlacement` overrides

---

## 12. DEPLOYMENT

### Vercel (or any Node host)
- Project root: `frontend/`
- Environment variables: everything in `frontend/.env.local.example`
- Production needs `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`, or quotas reset on every cold start

---

## 13. CURRENT STATUS

### ✅ Complete
- Audio/video transcription (browser-side chunking)
- AI study session generation with quality check
- Interactive quiz & flashcards with spaced repetition
- Mind map editor
- Contextual AI chat (Stude)
- Exercise evaluation with AI feedback
- Export to PDF/Markdown/CSV
- Dark mode with system preference
- Browser persistence (IndexedDB per account, localStorage fallback) with backup export/import
- **Unified GSAP animation system** (Phases 1-5)
- **Interactive tutorial overlay** with spotlight + keyboard
- **Skeleton loading screens** for AI generation
- **Mobile-responsive layout** across all pages
- **Accessibility audit** — WCAG AA contrast, semantic HTML, ARIA roles/attributes
- **Color contrast WCAG AA** — all text/background combinations pass ≥4.5:1
- **399 unit tests + 93 E2E tests per browser (9 specs)**
- **Per-user, per-IP and global daily AI quotas**

### Known Issues
None — all critical issues resolved.

### Planned (Long-term)
- Cloud sync (sessions across devices)
- Real OAuth integrations (Google Calendar, Outlook, ...) — framework shipped, connections pending owner keys
- Mobile app (React Native)
- Live class integration
- URL transcription
- Additional i18n languages

---

## 14. GETTING HELP

**Architecture questions?** → See section 4  
**Code style?** → See section 3  
**Animation standards?** → See section 7  
**Accessibility?** → See section 8  
**Performance issues?** → Check section 9  
**Testing?** → See section 10  
**Mobile?** → See section 11  
**Deployment?** → See section 12

---

## 15. QUICK START FOR DEVELOPERS

```bash
# App + API (one process)
cd frontend && npm install && cp .env.local.example .env.local && npm run dev

# Unit tests
cd frontend && npm run test

# E2E tests
cd frontend && npm run test:e2e

# TypeScript check
cd frontend && npx tsc --noEmit
```

App and API: `http://127.0.0.1:3000`

---

**Last Updated:** 2026-12-03  
**License:** Proprietary © [Juan Pablo Zanolli](https://github.com/Juanzaan)
