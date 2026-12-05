# AGENTS.md — Guía para agentes de IA trabajando en Studere

**Studere** es una plataforma SaaS que convierte grabaciones, transcripciones y notas de clase en material de estudio completo (resúmenes AI, flashcards, quizzes, mapas mentales) + **Stude**, un tutor AI con contexto de sesión.

## Stack y estructura

- **`frontend/`** — Next.js 16 (App Router), React 19, TypeScript strict, Tailwind 4 (tokens in `app/globals.css` `@theme inline`, no `tailwind.config.ts`), Motion (animaciones), Recharts, Clerk 7, Vitest + Playwright
- **API** — route handlers en `frontend/app/api/*` dentro de la misma app; modelo vía cualquier API compatible con OpenAI (`AI_BASE_URL`/`AI_API_KEY`/`AI_MODEL`), transcripción opcional Whisper-compatible, cuotas diarias por usuario/IP/global (Upstash Redis en prod). Ya no hay `backend/` ni Azure.
- UI en español (es-AR); código y commits en inglés. No agregar emojis a archivos salvo que el usuario lo pida.

## Dos clones, un repo (leer antes de tocar nada)

Hay **dos clones del mismo repo** en esta máquina. Confundirlos ya costó una sesión entera.

| Clon | Ruta | Rol |
|---|---|---|
| **Canónico** | `OneDrive\Documentos\Default Project` | Desde acá se verifica, commitea y pushea. Tiene el `.env.local` real. |
| **De trabajo** | `Projects\studere` | Donde Claude edita. |

Reglas:

1. **Claude edita en `Projects\studere`.** opencode verifica y commitea desde el canónico.
2. **Sincronizar solo con `git pull --ff-only`.** Si el fast-forward falla, alguien divergió: resolver a mano, no forzar.
3. **`.env.local` vive únicamente en el canónico.** Copiarlo al clon de trabajo antes de empezar, o el build revienta con `@clerk/nextjs: Missing publishableKey` y falla el prerender de las rutas estáticas.
4. **Los worktrees no heredan nada ignorado.** Un worktree nuevo arranca sin `node_modules` y sin `.env.local`: `npm install` + copiar el env antes de verificar.

**Trampa de OneDrive:** OneDrive re-escribe mtimes, así que `git status` puede mostrar ~146 archivos como `M` sin un solo cambio real (stat-dirty). **Verificar siempre con `git diff` antes de descartar algo** — un `git checkout .` a ciegas ahí borra trabajo de verdad.

## Handoff entre agentes

El ciclo que funciona:

1. **Claude** propone e implementa el fix en `Projects\studere`.
2. **opencode** lo revisa y verifica en el canónico: `typecheck` + `build` + suite de tests.
3. **opencode** commitea con Conventional Commits.
4. El clon de Claude se pone al día con `git pull --ff-only`.

**Nunca dos agentes editando los mismos archivos a la vez.** Dividir el trabajo por archivo, no por "área" — dos agentes en la misma área terminan en el mismo archivo. Si hace falta trabajo en paralelo, decir explícitamente qué archivos toca cada uno.

## Comandos (siempre desde `frontend/`)

```bash
npm run typecheck        # tsc --noEmit (OBLIGATORIO tras tocar código)
npm run lint             # ESLint (eslint-config-next); 0 errores, los warnings quedan visibles
npm run test -- --run    # suite unit (Vitest, fileParallelism=false)
npx vitest run src/tests/unit/<file>   # correr un archivo puntual
npm run test:e2e         # Playwright E2E
npm run build            # build de producción
```

- En Windows, git requiere `$env:Path += ";C:\Program Files\Git\cmd"` antes de usar.
- Vitest es pesado en memoria: usar `npm run test` (ya incluye `NODE_OPTIONS=--max-old-space-size=6144`). No correr `npx vitest` directo sin esas flags.

## Reglas de oro

1. **`tsc --noEmit` limpio + suite verde ANTES de dar una tarea por terminada.** Nunca reportar "listo" sin verificar.
2. **Nunca commitear `node_modules/`, `.env*` reales, artefactos ni capturas.** `git add` con rutas explícitas; revisar `git status` antes de commitear.
3. **Los agentes no generan ni rotan keys.** `CLERK_SECRET_KEY` la rota el owner desde el dashboard de Clerk. Un agente nunca inventa una key, nunca la commitea y no imprime su valor completo en logs ni en respuestas.
4. **Commits estilo Conventional Commits** (`fix(frontend): ...`, `feat(api): ...`). Sin amend, sin force-push.
5. **Antes de usar una librería nueva, verificar que no exista ya en `package.json`.** Seguir los patrones existentes (contexts, hooks, componentes).
6. **Landing:** `/` sirve `public/landing.html` (HTML estático, sin framework ni GSAP) vía rewrite en `frontend/proxy.ts`; `app/page.tsx` solo redirige y `/landing-prototype.html` redirige 301 a `/`. Reglas de diseño y de copy en `frontend/docs/LANDING.md`: todo lo que afirma tiene que coincidir con la política de privacidad y las cuotas.
7. **Presupuesto:** las sesiones de desarrollo tienen presupuesto en USD. Parar y reportar al llegar al límite, no seguir silenciosamente.
8. **Docs a fecha en el mismo commit:** todo cambio de comportamiento o estructura actualiza en el MISMO commit los docs que lo referencian (`README.md`, `CHANGELOG.md`, `AGENTS.md`, `CODING_STANDARDS.md`, `frontend/README.md`, `frontend/e2e/README.md`). Antes de dar una tarea por terminada, grepear `*.md` por el archivo/feature tocada y verificar que nada quedó desactualizado — no copiar texto de docs viejos sin contrastarlo contra el código actual.

## Convenciones de código

- **Storage:** patrón normalize-on-read — los datos se normalizan al LEER (`session-normalizer.ts`), `undefined` → backfill, `[]` intencional se respeta. No normalizar al escribir.
- **Minutos de la clase:** el transcript solo tiene tiempos reales si `session.transcriptTimed` es `true` (viene de una transcripción con segmentos). Texto pegado, fotos y sesiones viejas no tienen tiempos ni hablantes: no mostrar ni citar minutos inventados. Helpers en `lib/transcript-excerpt.ts`.
- **Persistence:** `useThrottledPersist` para writes frecuentes; `upsertSession` devuelve `boolean` (quota); surface fallos al usuario con `useToastContext`.
- **Storage (IndexedDB por usuario):** las clases, materias e intentos viven en una base IndexedDB por cuenta de Clerk (`studere-<userId>`, `lib/db.ts`), cargada en un cache en memoria al arrancar (`hydrateStorage` en `lib/storage-hydrate.ts`, corrido por `components/storage-gate.tsx`; `lib/storage-cache.ts`). `lib/storage.ts` sigue siendo síncrono: lee del cache y escribe en el cache + base en segundo plano (write-through async). La primera vez se migra el localStorage viejo (`studere.sessions.v1`, etc.) a la primera cuenta que entra; si IndexedDB no abre en 5 s, la app sigue sobre localStorage. Backup/restauración en `lib/backup.ts`. No leer ni escribir `localStorage` directo para datos de clases.
- **Materias:** `lib/materia-types.ts` (tipos), `lib/materias.ts` (operaciones), `lib/materia-resolve.ts` (a qué materia cae una clase). Cada clase lleva `materiaId` (y sigue con `course` de texto libre para mostrar y compatibilidad) y `classDate`; las semanas y los temas salen del programa de la materia. Páginas `app/(app)/materias/page.tsx` y `app/(app)/materias/[id]/page.tsx`, componentes en `components/materias/*`. `lib/topic-placement.ts` ubica cada clase en sus temas/semana con la respuesta de `generate-study-session`.
- **Temas:** colores vía CSS vars (`--c-blue`, `--c-surface`...). Recharts los usa directo como `var(--c-...)`.
- **Seguridad:** nunca `innerHTML` con datos de usuario (usar `md-renderer.tsx`, ya sanitiza hrefs); escapar en tooltips/exporters.
- **Side effects:** no poner efectos secundarios dentro de updaters de estado (`setState(fn)`) — usar `useEffect` con refs de dedupe.
- **Tests unitarios** en `frontend/src/tests/unit/` con Vitest; tests E2E en `frontend/e2e/` con Playwright.

## Arquitectura clave

- **Frontend:** `app/` (páginas), `components/` (UI), `lib/` (lógica: storage, api, generadores, analytics), `src/shared/` (hooks y componentes compartidos)
- **API:** `app/api/{generate-study-session,transcribe-audio,read-board,import-programme,stude-chat,evaluate-exercise,usage}/route.ts`; la lógica vive en `lib/server/` (ai, prompts, study-session-config, generate, programme, images, rate-limit, cache, http). Los archivos `route.ts` solo exportan handlers: los helpers van en `lib/server/` (Next rechaza exports extra en rutas).
- **Auth:** Clerk. Las rutas `/api/*` las saltea el proxy (`proxy.ts`, ex `middleware.ts`) y cada handler llama `requireCaller()` (`lib/server/http.ts`) → 401 JSON si no hay sesión.
- **Cuotas:** toda ruta de IA llama `chargeQuota()` después de validar y de mirar el cache (un cache hit no se cobra). Si el store de cuotas falla, se rechaza (fail closed).
- **Pagos (Polar):** `lib/server/billing.ts`. Polar es merchant of record; la app no guarda estado de pagos: lee el plan con `customers.getStateExternal(userId de Clerk)` (cache 5 min; si Polar no responde, deja pasar 1 min). Prueba de 7 días desde que se crea la cuenta de Clerk, sin tarjeta. `chargeQuota()` responde 402 `plan_required` si la prueba terminó y no hay suscripción; el cliente muestra un toast con "Ver planes" (`/billing`). Sin `POLAR_ACCESS_TOKEN`/`POLAR_PRODUCT_ID` todo queda abierto.
- **Flujo de audio:** el navegador decodifica y parte en Opus de ~5 min (WebCodecs, `lib/ogg-opus.ts`) o en WAV de ~100 s si no hay encoder (≤4 MB por request, límite de body serverless); cada parte se reintenta sola si se corta la red; máximo 30 min. `MAX_TRANSCRIPT_LENGTH` = 60000 chars en `lib/server/generate.ts`.

## Git y ramas

- Rama principal: `main` (regla remota: cambios vía PR; el owner puede bypassear). Workflow: rama propia → PR → merge.
- El workflow de CI vive en `.github/workflows/ci.yml` (GitHub solo lee la raíz, no `frontend/.github/`) — CI corre tsc + lint + vitest + build + E2E.

## Issues abiertas

Dos en cola en el milestone `v0.2`. **Una por sesión de Claude, sin mezclar** — cada una toca archivos distintos y combinarlas hace el review imposible.

| # | Tema | Prioridad |
|---|---|---|
| #6 | Calendario | `priority: low` |
| #4 | Limpiar git history | `priority: medium` |

Cerradas: #7 (integración framework, PR #20) y #3 (E2E con login de Clerk, PR #12) — el milestone v0.2 las tiene en `Done`.

El `config.yml` (`ISSUE_TEMPLATE/config.yml`) y los templates de issues ya existen: usarlos en lugar de abrir issues a mano. Al crear/editar issues: label de tipo (`enhancement`/`bug`/`ci`/`chore`/`docs`/`security`) + label de prioridad (`priority: high`/`medium`/`low`) + milestone `v0.2`, y cuerpo con checklist de objetivos y criterios de aceptación.
