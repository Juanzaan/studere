# Studere — app

This folder is the whole application: the Next.js UI and its AI API
(`app/api/*`, with the server logic in `lib/server/`). The project README at the
repository root covers what it does, how it is built and how to deploy it.

```bash
npm install
cp .env.local.example .env.local   # Clerk + AI provider keys
npm run dev                        # http://127.0.0.1:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | dev server |
| `npm run build` | production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test -- --run` | Vitest unit suites (`src/tests/unit/`) |
| `npm run test:e2e` | Playwright, signs in with a Clerk test user (see `e2e/README.md`) |

Where things are:

- `app/(app)/` — signed-in pages (dashboard, library, materias, materia, session, analytics, ...)
- `app/api/` — AI routes; each checks the Clerk session and charges the daily quota
- `lib/server/` — model client, prompts, quality gate, quotas, cache
- `lib/` — browser-side API client, browser storage (IndexedDB per account, localStorage fallback; `storage.ts`, `storage-cache.ts`, `storage-hydrate.ts`, `backup.ts`), audio chunking, types
- `components/` — UI
- `public/landing.html` — the landing page, served at `/` by `proxy.ts` (design notes in `docs/LANDING.md`)
