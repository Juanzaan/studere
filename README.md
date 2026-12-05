<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
    <img src="docs/assets/hero-light.svg" alt="Studere — record the class, leave with a study pack" width="860">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/Juanzaan/studere/actions/workflows/ci.yml"><img src="https://github.com/Juanzaan/studere/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-proprietary-b36205" alt="Proprietary license"></a>
</p>

Studere turns a class recording into a study pack: a structured summary, flashcards, a
quiz with explanations, a mind map, action items, and exercises it can grade. It also
ships Stude, a tutor that answers follow-up questions with that session as context.

Bring a two-hour lecture, a pasted transcript, or a photo of the whiteboard. Accounts
are Clerk-backed, so every library is private to whoever recorded it.

> Proprietary, source-available for evaluation only. Commercial use, redistribution,
> and reuse in other projects are not permitted — see [LICENSE](LICENSE).

## Why it is built this way

**A long recording cannot be sent in one request.** Serverless functions cap request
bodies at about 4.5 MB, which a phone recording of a single class blows past. So the
browser does the heavy part: it decodes the file with the Web Audio API, resamples it
to mono and re-encodes it in parts: ~5 min of 24 kbps Opus (about 0.9 MB) with WebCodecs
where the browser has it, ~100 s of 16 kHz WAV (about 3 MB) where it does not. The parts
are transcribed one after another and stitched together, and a part that fails on the
network is retried on its own. The server never holds the whole recording, and there is
no blob storage or FFmpeg to run. The cost is that decoding happens in the visitor's
memory, which is why the demo caps recordings at 30 minutes.

**Generated material is worth nothing if it is thin.** Every study pack is scored after
generation — summary depth, concept count, explanation length — and sections that come
back weak get a targeted second pass before anything is cached. A quiz whose answer
explanations are one line each is technically a quiz and practically useless, and the
model produces those often enough that trusting the first response is not an option.

**Sessions live in the browser first.** Study data is persisted client-side, in one
IndexedDB database per signed-in account (`studere-<userId>`, loaded into memory at
start; localStorage only where IndexedDB cannot open), and the API stays stateless,
which keeps hosting free and makes the app usable while the AI provider is down. Data
from before IndexedDB is moved into the first account that signs in on that browser.
The tradeoff is real and known: a library does not follow you to another device on its
own; "Exportar copia" / "Importar copia" in the library carry it over as a file.

**A public demo that calls a paid model needs a ceiling.** Every AI call is charged
against three daily counters: the Clerk user, the client IP, and a global total. One
person cannot drain the budget by making new accounts, one shared network cannot
drain it for everyone, and the global ceiling caps the worst day. Repeats of the same
input are served from cache and cost nothing.

## How it works

```
audio ─→ browser: decode → mono → ~5 min Opus parts (WAV fallback) ─→ /api/transcribe-audio ×N ─→ transcript + [mm:ss] segments
board photo ─→ browser: downscale to 1600 px JPEG ─→ /api/read-board (vision model) ─→ transcript
programme ─→ browser: text/CSV, PDF text (pdf.js, lazy) or ≤4 photos/scanned pages ─→ /api/import-programme ─→ review screen ─→ materia

transcript ─→ /api/generate-study-session ─→ quality gate ─┬─ passes ──────→ study pack
                                                 ▲         └─ weak sections ─┐
                                                 └───────── enrichment pass ─┘

study pack ─→ summary · flashcards · quiz · mind map · action items · exercises
              /api/stude-chat answers follow-ups, citing the class minute as [mm:ss] when the transcript is timed
              /api/evaluate-exercise grades answers

every AI route: Clerk session → daily quota (user · IP · global) → model
```

Generation, transcription and chat replies are cached in process, keyed by a hash of
their inputs; chat keys include the user ID, since the same question about the same
session is still a different answer for a different person. Imported programmes are
keyed by content only: a course's programme is the same for every student.

## Running it locally

You need Node 20.12 or newer, a Clerk application, and an API key for any
OpenAI-compatible chat model (AgentRouter, DeepSeek, OpenRouter, OpenAI...). Audio
transcription needs a second, optional key for a Whisper-compatible endpoint such as
Groq. Without an AI key the UI still runs and sessions can be built from pasted notes
with the local generator, but nothing is sent to a model.

```bash
git clone https://github.com/Juanzaan/studere.git
cd studere/frontend
npm install
cp .env.local.example .env.local   # then fill in the keys
npm run dev                        # open http://127.0.0.1:3000
```

Open the app at `127.0.0.1:3000`, not `localhost:3000`. On a dual-stack host `localhost`
resolves to `::1` first, and over IPv6 the Next dev server sends response headers but
never flushes the body — the request hangs while the server log cheerfully reports `200`.
Playwright's base URL is pinned to the IPv4 address for the same reason.

## Configuration

Everything lives in `frontend/.env.local` (copy `.env.local.example`, which documents
every variable):

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | yes | Clerk dashboard → API keys |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | for AI | any OpenAI-compatible chat API, e.g. `https://agentrouter.org/v1` + `deepseek-v4.1-flash` |
| `AI_VISION_MODEL` | no | enables sessions from a whiteboard photo and grading photographed answers |
| `AI_JSON_MODE` | no | `off` if the provider rejects `response_format` |
| `TRANSCRIBE_BASE_URL` / `TRANSCRIBE_API_KEY` / `TRANSCRIBE_MODEL` | no | Whisper-compatible endpoint; without it audio upload is disabled |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | prod | quota counters; without them they live in memory |
| `RATE_LIMIT_*` | no | per-user, per-IP and global daily limits |
| `POLAR_ACCESS_TOKEN` / `POLAR_PRODUCT_ID` / `POLAR_ENVIRONMENT` | for payments | Polar organization token and the monthly product; `POLAR_ENVIRONMENT=sandbox` to test. Without them billing is off and everything is open |
| `E2E_CLERK_USER_EMAIL` | E2E only | Clerk test user, e.g. `e2e+clerk_test@example.com` |

Keys belong in the Clerk and provider dashboards, in the hosting provider's project
settings, and in GitHub Actions secrets — never in a commit.

## Stack

| Layer | What |
|---|---|
| App | Next.js 16 App Router, React 19, TypeScript strict, Tailwind 4, Motion, SVG mind map, Recharts (analytics), KaTeX |
| Auth | Clerk (`@clerk/nextjs` v6) with custom sign-in/sign-up UI |
| API | Next.js route handlers (`app/api/*`), any OpenAI-compatible chat + transcription API via `fetch`, Upstash Redis for quotas |
| Payments | Polar (`@polar-sh/sdk`) as merchant of record: checkout, customer portal, global VAT |
| Testing | Vitest + Testing Library, Playwright (Chromium), axe-core |
| CI | GitHub Actions — typecheck, unit tests, production build, E2E; CodeQL on a separate workflow |

## API surface

All routes live in `frontend/app/api/` and require a Clerk session (401 otherwise).
Every AI route is metered (429 with `Retry-After` when a daily quota is spent) and,
once billing is on, needs the 7-day trial or a subscription (402 `plan_required`).

| Route | Purpose |
|---|---|
| `POST /api/generate-study-session` | Transcript to study pack, with the quality gate |
| `POST /api/transcribe-audio` | One multipart audio chunk (≤ 4 MB) to text and timed segments |
| `POST /api/read-board` | A photo of the whiteboard or of notes (≤ 3 MB data URL) to Markdown text; needs a vision model |
| `POST /api/import-programme` | A course programme (`{text}` or `{images}`, ≤ 4 data URLs) to weeks, topics and bibliography for the review screen; photos need a vision model |
| `POST /api/stude-chat` | Session-aware tutor |
| `POST /api/evaluate-exercise` | Exercise grading; photographed answers need a vision model |
| `GET /api/usage` | Enabled AI features and today's remaining quota |
| `GET /api/billing/status` | The user's plan (trial, active, expired) and the price on sale; `?fresh=1` skips the cache |
| `GET /api/billing/checkout` | Redirects to a Polar checkout for the monthly plan |
| `GET /api/billing/portal` | Redirects to Polar's customer portal: card, receipts, cancel |

## Layout

```
frontend/
  app/           (app)/ dashboard, library, materias, materias/[id], sessions/[id],
                 analytics, upcoming, integrations, starred, billing; api/ (AI
                 routes); sign-in/, sign-up/,
                 sso-callback/, dev/; terms/, privacy/ (public, ES + EN)
  components/    UI, session panels, auth screens, mind-map-graph.tsx
  lib/           API client, browser storage (IndexedDB), audio chunking, types
  lib/server/    model client, prompts, quality gate, quotas, cache (server-only)
  src/tests/     Vitest unit suites (unit/server/ covers the API)
  e2e/           Playwright specs plus the Clerk sign-in setup project
```

## Tests

```bash
cd frontend
npm run typecheck        # tsc --noEmit
npm test                 # Vitest
npm run test:coverage
npm run test:e2e         # Playwright; needs the Clerk test-user vars
npm run test:e2e:ui
```

The E2E suite signs in once in a `setup` project using `@clerk/testing`, saves the
session to `playwright/.clerk/user.json` (gitignored), and every spec inherits it. The
setup asserts on Clerk's user menu rather than on generic page structure — the page an
anonymous visitor gets bounced to renders the same landmarks, so a looser check would
pass while signed out and hand the whole suite a useless session.

CI runs typecheck, unit tests and a production build on Node 20, then the Chromium E2E
suite. CodeQL runs on its own workflow.

## Deploying

The whole app is one Next.js project, so it deploys anywhere that runs Next — Vercel
is the zero-config option. Set the project root to `frontend/`, copy the variables
from `.env.local` into the project settings, and create a free Upstash Redis database
for the quota counters (on serverless, in-memory counters reset on every cold start).
Generation can run past a minute on long transcripts; the route declares
`maxDuration = 120`.

## Security

- Every API route resolves the Clerk session server-side; there is no unauthenticated
  mode to forget to turn off.
- Quotas fail closed: if the counter store is unreachable, AI calls are refused rather
  than left unmetered.
- Exercise images must be inline `data:image/...;base64` URLs; remote URLs are
  rejected, so the grading endpoint cannot make the model provider fetch arbitrary
  addresses.
- Chat cache keys include the user ID. Generation and transcription caches are
  content-addressed and carry no identity, which is safe precisely because their
  outputs derive from nothing but the caller's own input.
- Client-supplied chat history is filtered to `user` and `assistant` turns, so a
  client cannot inject its own system prompt.
- 4xx/5xx responses carry generic messages; provider errors stay in the server logs.

Found something? Open a private security advisory rather than a public issue.

## Docs

- [CONTRIBUTING.md](CONTRIBUTING.md) — branch workflow, commit conventions, release process
- [CODING_STANDARDS.md](CODING_STANDARDS.md) — conventions this codebase actually follows
- [CHANGELOG.md](CHANGELOG.md) — Keep a Changelog, semver
- [AGENTS.md](AGENTS.md) — ground rules for AI agents working in this repo

## License

Proprietary, all rights reserved. You may read and evaluate the code. You may not use
it commercially, run a service with it, redistribute it, modify it, or reuse any part of
it elsewhere. See [LICENSE](LICENSE) for the binding terms; contact the author for
anything beyond evaluation.

Copyright 2026 [Juan Pablo Zanolli](https://github.com/Juanzaan).
