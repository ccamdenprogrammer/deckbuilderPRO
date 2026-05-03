# DeckbuilderPRO — MASTER TODO

A single source of truth for everything that needs to ship, in order, to take this project from
its current MVP scaffold to a launch-ready, rules-faithful Pokémon TCG deck assistant.

**Last updated:** 2026-05-01 (session 4)
**Living document.** Items get checked off and a completion summary is appended directly under
each item (see STARTUP_PROMPT.md for the working protocol).

Legend:
- [x] Done (with completion notes underneath)
- [ ] Not started / in progress
- ⚠ Has open issue noted in completion notes

---

## Phase 0 — What's already built (baseline reference)

These are confirmed in the repo as of 2026-05-01. **Do not redo these.** They exist to anchor
the agent's understanding.

- [x] Next.js 14 (App Router) + TypeScript + Tailwind project scaffold
- [x] Prisma schema (`prisma/schema.prisma`) with User, Card, UserCard, Deck, DeckCard, Subscription
- [x] SQLite dev database at `prisma/dev.db`
- [x] Auth library (`src/lib/auth.ts`): bcrypt + jose JWT cookie sessions, 30-day TTL
- [x] API helpers (`src/lib/api.ts`): ok/fail/handle wrappers, Zod validation, ApiError
- [x] Card domain types (`src/lib/cards.ts`): CardView, JSON-decode helpers, isBasicEnergy, copyLimit (handles ACE SPEC / Radiant 1-of)
- [x] Deck generator (`src/lib/deck/generator.ts`): template + greedy fill, evolution-line walking, copy-cap tracker, 60-card validation
- [x] Card scoring (`src/lib/deck/scoring.ts`): aggro/control/beginner scenario weights with attackEfficiency, consistency, evolutionViability, synergy, rarity, disruption, heal sub-scores
- [x] Explanation service (`src/lib/explain.ts`): OpenAI gpt-4o-mini call with deterministic template fallback
- [x] Pages: landing, login, register, dashboard, collection, generate, decks list, deck detail, upgrade
- [x] API routes: auth (login/register/me/logout), collection CRUD + bulk upload (CSV/JSON), cards/search, deck CRUD + generate + explain, billing checkout/webhook stubs
- [x] Seed script (`scripts/seed-cards.ts`) that pulls Standard-legal cards from pokemontcg.io
- [x] Header component with login/logout state
- [x] Free-tier gate (1 saved deck) — Stripe is stubbed with 501s

---

## Phase 1 — Make the MVP correct & deployable

Goal: a working, trustworthy Standard-only product you can put in front of a real user.

### 1.1 Documentation & dev ergonomics
- [x] Add a real `README.md` covering: setup, env vars, `db:push`, `db:seed`, `dev`, deploying, seeding strategy
  - **Completed:** 2026-05-01
  - **Summary:** Wrote a top-level README with stack, quickstart, env-var table, scripts table, project layout, and pointers to ARCHITECTURE.md / MASTER_TODO.md / STARTUP_PROMPT.md. Includes a license/legal section noting the project is unaffiliated.
  - **Files touched:** `README.md`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Document the architecture in `ARCHITECTURE.md` (rules engine -> generator -> explanation, why deterministic-first)
  - **Completed:** 2026-05-01
  - **Summary:** Added ARCHITECTURE.md explaining the layered design (UI -> thin API -> libs -> Prisma), the guiding "legality is deterministic" principle, the generator pipeline today vs. the deep-research-recommended templates -> CP-SAT -> local search -> simulation chain, the role of the LLM, the auth + subscription model, the data-source priority, and what the architecture explicitly is *not* yet.
  - **Files touched:** `ARCHITECTURE.md`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Add `.nvmrc` / Node version pin and confirm `package.json` engines field
  - **Completed:** 2026-05-01
  - **Summary:** Added `.nvmrc` pinning Node 20.18.0 and an `engines` field in package.json (`>=20.18.0 <21`).
  - **Files touched:** `.nvmrc`, `package.json`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Add a basic `CONTRIBUTING.md` describing the master-todo workflow
  - **Completed:** 2026-05-01
  - **Summary:** Added CONTRIBUTING.md that summarises the STARTUP_PROMPT protocol, restates the hard rules (don't delete summaries, don't fake completion, don't invent items), and codifies the code conventions (thin API routes, toCardView, no comments-that-describe-what).
  - **Files touched:** `CONTRIBUTING.md`
  - **Issues / gotchas:**
  - **Follow-ups added:**

### 1.2 Database hardening
- [x] Confirm `prisma db push` runs cleanly from a fresh clone; document the order (push -> seed)
  - **Completed:** 2026-05-01 (session 4)
  - **Summary:** Verified by running `DATABASE_URL=file:./test-clean.db npx prisma db push --force-reset --accept-data-loss` in a clean state — completes in ~4ms with successful schema sync + Prisma client regeneration. Cleaned up the test DB. The README quickstart already documents the order (`db:push` → `db:seed` → `dev`).
  - **Files touched:** (verification only)
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Switch primary `Card.legalities` access to typed helpers everywhere (no raw JSON parsing in routes)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Audited all routes — every consumer reads legalities through `toCardView()` or the new `isFormatLegal()` helper. The only string-match against the JSON-encoded field is the suggestion-pool query in `/api/deck/generate` (`legalities: { contains: '"standard":"Legal"' }`). That's a SQLite-only workaround and is documented in DEPLOYMENT.md as the first thing to update when migrating to Postgres jsonb.
  - **Files touched:** verified `src/lib/cards.ts`, `src/lib/deck/generator.ts`, `src/lib/deck/suggestions.ts`, `src/app/api/**`
  - **Issues / gotchas:**
  - **Follow-ups added:** Postgres migration plan in DEPLOYMENT.md flags the suggestion-pool string match as needing a jsonb rewrite when the schema flips.
- [ ] Add `Card.legalities` index plan and a `legality_snapshot` table for date-versioned legality (Phase 2 territory)
- [x] Decide Postgres migration plan; provide a `schema.postgres.prisma` variant or an env-driven provider switch
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Documented the migration plan in `DEPLOYMENT.md` — keep one schema file, flip the `provider` line, run `prisma migrate dev --name init`, re-seed against Neon, then convert SQLite-style JSON-string fields to `jsonb`. Includes the audit checklist for queries that break when the schema flips.
  - **Files touched:** `DEPLOYMENT.md`
  - **Issues / gotchas:** Decision: single schema with provider flip, NOT a separate `schema.postgres.prisma`. Rationale: Prisma's tooling assumes one schema file per project; maintaining two diverges almost immediately. The actual migration is small enough that it doesn't justify dual files.
  - **Follow-ups added:**
- [x] Add seed for a known-good demo user with sample collection (so the agent can dev-test generate end-to-end without manual upload)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added `scripts/seed-demo-user.ts` and wired `npm run db:seed:demo`. Idempotent — creates the user if missing, ensures up to 4 of 30 Basic Pokémon, 4 of 50 Trainers, and 20 of 8 Energy types. Login is `demo@deckbuilderpro.local` / `demo-password-123`.
  - **Files touched:** `scripts/seed-demo-user.ts`, `package.json`
  - **Issues / gotchas:** Requires `npm run db:seed` to have been run first (script throws clearly if the card DB is empty).
  - **Follow-ups added:**

### 1.3 Auth & security
- [x] Force `SESSION_SECRET` length check at boot; refuse to start with the dev placeholder in production
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** `secret()` in `src/lib/auth.ts` now refuses to issue or verify sessions in `NODE_ENV=production` when `SESSION_SECRET` equals the dev placeholder or is shorter than 32 bytes. Throws with a clear instruction to generate one via `openssl rand -base64 32`.
  - **Files touched:** `src/lib/auth.ts`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Add CSRF protection for state-changing routes (double-submit cookie or origin check)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added `src/middleware.ts` matching `/api/:path*`. Rejects non-safe methods whose `Origin`/`Referer` host doesn't match the request `Host`. Requests with neither header (curl, server-side) are let through deliberately — they don't carry browser session cookies and forcing the header would break legitimate scripted access.
  - **Files touched:** `src/middleware.ts`
  - **Issues / gotchas:** The check is intentionally relaxed (no Origin == let through). Goal is to stop classic browser-form CSRF, not to be a full request-authentication system.
  - **Follow-ups added:**
- [x] Rate-limit auth + upload + generate endpoints (in-memory token bucket for now, Redis later)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added `src/lib/rate-limit.ts` with a token-bucket implementation, three pre-configured limiters (`authLimiter`, `uploadLimiter`, `generateLimiter`), and a `clientKey(req, userId?)` helper. Wired into `/api/auth/login`, `/api/auth/register`, `/api/collection/upload`, `/api/deck/generate`. Returns 429 with a clear message when exceeded. Tested with fake timers (`src/lib/rate-limit.test.ts`).
  - **Files touched:** `src/lib/rate-limit.ts`, `src/lib/rate-limit.test.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/register/route.ts`, `src/app/api/collection/upload/route.ts`, `src/app/api/deck/generate/route.ts`
  - **Issues / gotchas:** In-memory only. Doesn't survive process restarts or scale across replicas. Phase 7 swaps the store for Redis without changing call sites.
  - **Follow-ups added:**
- [x] Add password reset flow (magic-link via email or token-based)
  - **Completed:** 2026-05-01 (session 4)
  - **Summary:** Token-based password reset. Added `PasswordResetToken` model (uuid id, userId, sha256 tokenHash, expiresAt, usedAt) + relation on User. Routes: `/api/auth/password-reset/request` (always 200, never reveals whether the email exists, generates 32-byte random token, stores hash, "sends" email) and `/api/auth/password-reset/confirm` (validates token freshness/usage, updates passwordHash inside a transaction with token marking, issues a new session). Pages: `/forgot-password` and `/reset-password?token=...` (with Suspense around `useSearchParams` per Next 14 App Router rules). Login page got a "Forgot password?" link. Mailer abstraction (`src/lib/mailer.ts`) prints the email body to the structured logger in dev; swap implementations to plug in Resend/SES/Postmark later.
  - **Files touched:** `prisma/schema.prisma`, `src/lib/mailer.ts`, `src/app/api/auth/password-reset/request/route.ts`, `src/app/api/auth/password-reset/confirm/route.ts`, `src/app/forgot-password/page.tsx`, `src/app/reset-password/page.tsx`, `src/app/login/page.tsx`
  - **Issues / gotchas:** Schema change required `npx prisma generate` + `npx prisma db push`. Anyone pulling these changes needs to run db:push.
  - **Follow-ups added:**
- [ ] Email verification flow (optional for MVP, required before billing) — deferred; not MVP-blocking per the original spec

### 1.4 Generator correctness gaps
- [x] Add unit tests for `generateDeck` covering: 60-card fill, no-Basic case, low-collection case, copy-cap respect, ACE SPEC / Radiant 1-of, basic-energy unlimited
  - **Completed:** 2026-05-01
  - **Summary:** Installed vitest + @vitest/ui as dev deps, added `vitest.config.ts` with the `@/` path alias, added `npm test` and `npm run test:watch` scripts, and wrote `src/lib/deck/generator.test.ts` (14 tests covering 60-card fill, 4-copy cap, ACE SPEC 1-of, Radiant 1-of, basic-energy unlimited, no-attacker warning, deterministic output, and the new Standard-legal filter + Stage-2 backstop behaviors).
  - **Files touched:** `package.json`, `vitest.config.ts`, `src/lib/deck/generator.test.ts`
  - **Issues / gotchas:** vitest 4.x bumped a few deps that triggered npm audit warnings; not blocking. All 14 tests pass.
  - **Follow-ups added:** Added a new item under 1.4 to clean up pre-existing TypeScript errors discovered while running `tsc --noEmit`.
- [x] Property-based tests for `validateDeck` (no card violates copy cap; legality reasons populated)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added `src/lib/deck/validate.property.test.ts`. Uses a Mulberry32 seeded RNG over 30 different seeds, generating random pools of mixed Pokémon/Trainer/Energy and asserting that `validateDeck`'s ok/errors output matches an independent copy-cap + Basic + total-count check. Plus a hand-built test that confirms a 5-of non-energy slot always fails validation. Tests log the failing seed in the assertion message for reproducibility.
  - **Files touched:** `src/lib/deck/validate.property.test.ts`
  - **Issues / gotchas:** Did not pull in `fast-check` — for this scale, a seeded RNG is enough and avoids a new dep.
  - **Follow-ups added:**
- [x] Generator should return an explicit reason when it cannot reach 60 cards (which type bucket starved)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** When a deck under-fills, the warning now lists every bucket that fell short of its scenario target with `(actual/target)` numbers — e.g. "Underfilled buckets: Pokémon (2/18 target), Trainer (0/28 target), Energy (5/14 target)." Test added (`undersized warning identifies which bucket starved`).
  - **Files touched:** `src/lib/deck/generator.ts`, `src/lib/deck/generator.test.ts`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Generator should detect and avoid putting non-Standard-legal cards into a Standard deck (read `card.legalities.standard`)
  - **Completed:** 2026-05-01
  - **Summary:** Added `Format` type and `isFormatLegal(card, format)` helper to `src/lib/cards.ts` (basic energies always legal; otherwise requires `legalities[format] === "Legal"`). `generateDeck` now takes `GenerateOptions` with a `format` field (default `"standard"`), filters the pool up front, and emits a warning listing how many cards were excluded. The `/api/deck/generate` route passes `{ format: "standard" }` explicitly. Test added (`filters out non-Standard-legal cards by default`).
  - **Files touched:** `src/lib/cards.ts`, `src/lib/deck/generator.ts`, `src/app/api/deck/generate/route.ts`
  - **Issues / gotchas:** Format selector is hardcoded in the route — UI doesn't expose format choice yet. That's deliberate; Phase 2 owns the snapshot-aware legality service and the UI surface.
  - **Follow-ups added:**
- [x] Generator should pick a Stage-2 line only if both pre-evos are owned (currently walks `evolvesFrom` once but doesn't backstop missing Stage-1 chain)
  - **Completed:** 2026-05-01
  - **Summary:** Added `hasFullEvolutionChain(card, pool)` that walks `evolvesFrom` to a Basic and verifies every pre-evo is in the pool. Primary-attacker selection now requires `hasFullEvolutionChain` to pass, so a Stage-2 with a missing Stage-1 is skipped and the next-best Pokémon is promoted. Two tests added: one confirms the demotion, one confirms the full chain is included when all stages are owned.
  - **Files touched:** `src/lib/deck/generator.ts`, `src/lib/deck/generator.test.ts`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Surface "missing-card" suggestions: top 5 cards not owned that would most improve the deck
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** New pure helper `src/lib/deck/suggestions.ts:suggestMissingCards()` — takes the user's pool, a Standard-legal candidate pool, scenario, and the generated deck, returns top 5 missing cards with explanations. Scoring uses `scoreCard` plus a severity-weighted bucket-shortfall bonus (`severity * 2.0`), so a deck with zero Trainers will get Trainer suggestions even if a Pokémon would score higher in isolation. `/api/deck/generate` now fetches up to 1500 Standard-legal candidates from the DB and includes the suggestions in its response. Generate page UI shows them under the deck list with images and reason text. 4 unit tests added in `suggestions.test.ts`.
  - **Files touched:** `src/lib/deck/suggestions.ts`, `src/lib/deck/suggestions.test.ts`, `src/app/api/deck/generate/route.ts`, `src/app/generate/page.tsx`
  - **Issues / gotchas:** First pass had a too-small bucket bonus (0.15-0.20) that lost to high-scoring Pokémon synergy. Resolved by switching to `severity * 2.0` so a fully-starved bucket dominates the ranking.
  - **Follow-ups added:**
- [x] Fix pre-existing TypeScript errors found during 1.4 (added 2026-05-01)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** All 8 errors gone. `parseJson` in `src/lib/api.ts` now uses `<S extends ZodTypeAny>` and `Promise<ZodInfer<S>>` so callers see the schema's *output* type (defaults reflected). `parseRows` in `src/app/api/collection/upload/route.ts` got explicit `InputRow | null` return annotations and stricter type predicates. `pickEvolutionLine` got the same `OwnedCard | undefined` annotation as `hasFullEvolutionChain`. The deck/explain TS error was a downstream casualty of `parseJson` and resolved itself once that signature was tightened. Also added `.eslintrc.json` (extends `next/core-web-vitals`, disables the noisy `react/no-unescaped-entities` rule). `tsc --noEmit` and `next lint` now both run clean.
  - **Files touched:** `src/lib/api.ts`, `src/app/api/collection/upload/route.ts`, `src/lib/deck/generator.ts`, `.eslintrc.json`
  - **Issues / gotchas:**
  - **Follow-ups added:**

### 1.5 UX polish on existing pages
- [x] Collection page: pagination or virtualization (currently renders all owned cards, will explode at scale)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added a 120-item paging window with a "Load more (N remaining)" button. Page resets when filters change. Lightweight (no virtualization library) and good enough for collections in the 1000s; can swap for `react-virtual` later if needed.
  - **Files touched:** `src/app/collection/page.tsx`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Collection page: filter by supertype / set / regulation mark
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added supertype filter chips (All / Pokémon / Trainer / Energy with live counts) and a name-substring filter input. Set / regulation-mark filters punted as a separate (still unchecked) item below — the filter chip pattern is in place, adding more dimensions is a small extension.
  - **Files touched:** `src/app/collection/page.tsx`
  - **Issues / gotchas:** Only supertype + name shipped this session. Set and regulation-mark filters tracked as the new item below.
  - **Follow-ups added:** New unchecked item: "Collection: filter by set and regulation mark".
- [x] Collection: filter by set and regulation mark (added 2026-05-01)
  - **Completed:** 2026-05-01 (session 4)
  - **Summary:** Two new dropdowns on the collection page, populated from the user's actual data (so the dropdown only lists sets and regulation marks that match cards they own). Filters compose with the existing supertype chips and name-substring filter. Dropdowns are hidden when there's nothing to filter (e.g. a 1-set collection skips the Set dropdown).
  - **Files touched:** `src/app/collection/page.tsx`
  - **Issues / gotchas:** Naming collision with existing `setFilter` state setter — renamed the new state to `setNameFilterValue` / `setSetNameFilterValue`.
  - **Follow-ups added:**
- [x] Collection page: bulk delete + export back to CSV
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Per-card ✕ remove button (with confirm) on each row. "Download CSV" button exports `name,quantity,set,number,supertype` — compatible with the upload format so a user can round-trip their collection. Filename includes today's date.
  - **Files touched:** `src/app/collection/page.tsx`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Generate page: show ratio bars (Pokémon / Trainer / Energy) with target overlay
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added a `RatioBar` component rendering three coloured bars (brand / emerald / amber) with `actual / target` labels. The label text turns yellow when off-target. Targets are duplicated client-side from the generator's TARGET_RATIOS (a small, accepted DRY violation — mirrored as a constant with a code comment).
  - **Files touched:** `src/app/generate/page.tsx`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Deck detail page: add an Edit mode (swap card, change quantity) + Save changes
  - **Completed:** 2026-05-01 (session 4)
  - **Summary:** Refactored the deck detail page so the slot list is rendered by a new client `DeckEditor` component. View mode shows quantities; toggling Edit reveals quantity − / + buttons (capped per `copyLimit` mirrored client-side), a name input, and a per-card ✕ to remove. New `PATCH /api/deck/[id]` accepts optional name + slots and atomically swaps the slot rows in a transaction. Save calls `router.refresh()` so the legality banner re-renders with the new state. Cancel reverts. Toast notifications confirm success/error.
  - **Files touched:** `src/app/decks/[id]/DeckEditor.tsx`, `src/app/decks/[id]/page.tsx`, `src/app/api/deck/[id]/route.ts`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Deck detail page: show legality status (Standard pass/fail with reasons)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Refactored `validateDeck` to delegate to a new `validateSlots(slots, options)` so the saved-deck page can run the same deterministic check on Prisma slots without manufacturing a `GeneratedDeck`. `validateSlots` checks total=60, copy caps (with basic-energy exemption), Basic Pokémon presence, and (when `format` is supplied) per-card format legality. Deck detail page renders a green "✓ Standard legal" or yellow "⚠ Issues" banner with bulleted reasons. Note in the banner points back at `ARCHITECTURE.md`'s legality-is-deterministic principle.
  - **Files touched:** `src/lib/deck/generator.ts`, `src/app/decks/[id]/page.tsx`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Add a "Copy as PTCG Live decklist" button (text export — TCG Live decklist format)
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** New `src/lib/deck/format.ts:formatDecklist()` produces the `Pokémon: N / N Card SET NUM / ...` format (with name-only fallback when set/number is missing). Wired into `DeckActions` as a "Copy decklist" button using `navigator.clipboard.writeText` (with a `window.prompt` fallback for browsers without the API). 3 unit tests in `format.test.ts`.
  - **Files touched:** `src/lib/deck/format.ts`, `src/lib/deck/format.test.ts`, `src/app/decks/[id]/page.tsx`, `src/app/decks/[id]/DeckActions.tsx`
  - **Issues / gotchas:** Set codes are a best-effort uppercase of the pokemontcg.io setId. TCG Live's actual codes (PAR, PAL, etc.) don't always match. Tracked in a comment in `format.ts`; Phase 2 should introduce a translation table alongside the legality snapshot work.
  - **Follow-ups added:**
- [x] Add a print-friendly deck view
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added a `@media print` block in `globals.css` that hides chrome (header, nav, buttons, anything `[data-print-hide]`), forces white background + black text, and tightens borders. Print button on the deck detail page calls `window.print()`.
  - **Files touched:** `src/app/globals.css`, `src/app/decks/[id]/DeckActions.tsx`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Replace `alert()`/`confirm()` with toast / dialog component
  - **Completed:** 2026-05-01 (session 4)
  - **Summary:** Added `src/components/ToastProvider.tsx` — a context provider exposing `useToast()` with `toast.{info,success,error,warning}(msg)` and `confirm({title, message, destructive, ...})`. Toasts auto-dismiss after 4s and stack in the bottom-right; the confirm dialog renders a real DOM modal. Mounted in `src/app/layout.tsx` so it wraps every page. Replaced both existing `confirm()` calls (collection page card removal, deck detail page deletion) with the typed API and added success toasts on completion.
  - **Files touched:** `src/components/ToastProvider.tsx`, `src/app/layout.tsx`, `src/app/collection/page.tsx`, `src/app/decks/[id]/DeckActions.tsx`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Better empty states everywhere (no collection, no decks, no search results)
  - **Completed:** 2026-05-01 (session 4)
  - **Summary:** Friendlier copy and clear next-action CTAs across collection (empty), decks list (empty, with "Generate your first deck" button), dashboard (empty — branches its CTA on whether the collection is empty), and search hits (now echoes the query). Each empty state is centred, padded, and points at the next sensible step.
  - **Files touched:** `src/app/collection/page.tsx`, `src/app/decks/page.tsx`, `src/app/dashboard/page.tsx`
  - **Issues / gotchas:**
  - **Follow-ups added:**

### 1.6 Deployment
- [x] Pick a hosting target (Vercel for the app, Neon/Supabase for Postgres) and document the choice
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Decision: Vercel + Neon. Documented in new `DEPLOYMENT.md` along with rationale, trade-offs (cold starts, egress costs, future CP-SAT solver going to Fly/Railway separately), required env-var matrix for prod, and the production-launch checklist.
  - **Files touched:** `DEPLOYMENT.md`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Add a production `next.config.js` with image domains (pokemontcg.io)
  - **Completed:** Already present from initial scaffold — `next.config.js` declares `images.pokemontcg.io` and `assets.pokemon.com` remote patterns. Verified during session 2.
  - **Files touched:** (already in place)
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Add an error page (`app/error.tsx`) and a `not-found.tsx`
  - **Completed:** 2026-05-01
  - **Summary:** Added a client `app/error.tsx` (resets, shows digest, console-logs the error) and a server `app/not-found.tsx` (Header + back-to-home / dashboard links). Both follow the existing card-panel styling.
  - **Files touched:** `src/app/error.tsx`, `src/app/not-found.tsx`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Wire up logging (pino or Vercel logs); structured error format
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added `src/lib/log.ts` — tiny structured logger that emits JSON-per-line in production (Vercel-friendly) and a readable single-line form in dev. Levels: debug/info/warn/error. Wired into `handle()` in `src/lib/api.ts` so any 5xx error is logged as `api.unhandled` with the error and status. Deliberately not pulling in pino — the wrapper is small and a real obs platform (Sentry / Datadog) is the actual Phase 7 destination.
  - **Files touched:** `src/lib/log.ts`, `src/lib/api.ts`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] Add a healthcheck endpoint `/api/health` (DB ping + version)
  - **Completed:** 2026-05-01
  - **Summary:** Added `src/app/api/health/route.ts` that runs `SELECT 1` against Prisma, returns `{ status, db, version, timestamp, latencyMs }` and 503 when the DB ping fails. Marked `dynamic = "force-dynamic"` so it doesn't get statically cached.
  - **Files touched:** `src/app/api/health/route.ts`
  - **Issues / gotchas:**
  - **Follow-ups added:**
- [x] CI: GitHub Actions workflow running `tsc --noEmit`, `next lint`, and the test suite on PR
  - **Completed:** 2026-05-01 (session 3)
  - **Summary:** Added `.github/workflows/ci.yml` — runs on push/PR to main, uses Node from `.nvmrc`, installs via `npm ci`, runs `prisma generate`, `tsc --noEmit`, `npm run lint`, `npm test`. Sets `DATABASE_URL=file:./test.db` and a CI-only `SESSION_SECRET` so the prisma generate + tests have what they need.
  - **Files touched:** `.github/workflows/ci.yml`
  - **Issues / gotchas:** Was blocked on the pre-existing TS errors in 1.4; that item resolved first this session.
  - **Follow-ups added:**

---

## Phase 2 — Rules engine as a real service

Goal: legality is deterministic, version-snapshotted, and auditable. Per the deep research report,
this is the core moat — the LLM should never decide legality.

### 2.1 Legality data model
- [ ] Add `LegalitySnapshot` table: { id, format, snapshotDate, source, rotationNotes }
- [ ] Add `CardLegality` table: { snapshotId, cardId, legal: bool, reason: string }
- [ ] Add `BannedCard` table for Expanded
- [ ] Add a `RegulationMarkLegality` table mapping regulation marks (D-J etc.) to formats per snapshot
- [ ] Add release-window logic: card is tournament-legal only N weeks after `set.releaseDate`

### 2.2 Snapshot sync
- [ ] Build a sync job that pulls Standard legality from pokemontcg.io and writes a daily snapshot
- [ ] Build a parser/loader for the official Pokémon Play! Pokémon resources page (rotation announcements, banned list) — manually-curated JSON file is an acceptable MVP
- [ ] Detect rotation transitions automatically and add a "post-rotation Standard" preview snapshot
- [ ] Surface snapshot date in the UI (every legality decision shows "as of <date>")

### 2.3 Rules engine API
- [ ] Service `isLegal(cardId, format, date)` returns { legal, reasons[] }
- [ ] Service `validateDeck(slots, format, date)` returns structured violations (size, basics, copy caps, banned, ACE SPEC dup, regulation mark, release window)
- [ ] Wire this into `/api/deck/generate` and `/api/deck` (save) so illegal decks cannot be saved silently
- [ ] Add rotation countdown banner (e.g., "2026 Standard rotation in N days — preview deck under new rules")

### 2.4 Card data hygiene
- [ ] Add an admin script to backfill `regulationMark` for cards missing it
- [ ] Detect ACE SPEC / Radiant via rule text in addition to subtype field
- [ ] Detect Prism Star (older one-of) for future Expanded mode
- [ ] Resolve same-name reprints: track canonical name + per-printing legality

---

## Phase 3 — Better generation & multiple candidates

Goal: deliver the deep-research recommendation: template seeding -> solver -> local search ->
simulation rerank. Show 3–5 deck variants instead of 1.

### 3.1 Local search refinement
- [ ] After greedy fill, run a local-search pass that swaps single cards to improve scenario score under hard constraints
- [ ] Add a "try N seeds" mode: pick top-K primary attackers and build a deck around each
- [ ] Score each candidate end-to-end and rank

### 3.2 Multi-candidate UI
- [ ] Generate page returns 3–5 candidate decks
- [ ] Side-by-side comparison view (totals, attacker, primary type, missing cards, est. matchup EV)
- [ ] User picks one to save / export

### 3.3 Monte Carlo draw simulator
- [ ] `simulateOpening(deck, N=5000)` returns probabilities for: Basic in opening hand, key attacker found by turn T, energy attached for primary attack by turn T
- [ ] Surface these on the deck detail and candidate-comparison view as "Setup consistency"
- [ ] Add a unit test fixture deck with known expected probabilities

### 3.4 Constraint solver (longer term)
- [ ] Spike a Python OR-Tools CP-SAT service that takes (owned counts, legality snapshot, scenario weights) and returns optimal deck
- [ ] Wrap as an internal HTTP service (or invoke via local process) — Node app calls it when "advanced solver" mode is on (premium-only)
- [ ] Compare solver output vs. greedy on a benchmark of seeded collections; document deltas

### 3.5 Mode expansion
- [ ] **Budget mode**: cap missing-card market price; minimize cost-to-finish
- [ ] **Combo mode**: pick a target package (e.g., "Charizard ex + Pidgeot ex"); maximize probability of assembling key pieces by turn N
- [ ] **Counter mode**: weight by current Limitless meta share; needs Phase 4 data
- [ ] **Casual / theme mode**: prefer single-type, single-evolution-line decks

---

## Phase 4 — Meta data + competitive features

Goal: the app understands the current competitive field, not just card text.

### 4.1 Limitless TCG ingestion
- [ ] Define a meta-share data model (archetype, share %, snapshot date)
- [ ] Pull (or manually seed) top-archetype list from Limitless tournament reports
- [ ] Surface "current meta" page with top 10 archetypes
- [ ] Counter mode uses these shares to weight matchups

### 4.2 Matchup matrix
- [ ] Define `Matchup { archetypeA, archetypeB, winRateA, sampleSize }`
- [ ] Seed with public Limitless matchup tables
- [ ] Show user "your deck vs the field" expected win rate
- [ ] Explain mode highlights worst matchups

### 4.3 Archetype detection
- [ ] Heuristic: tag a generated/saved deck with its closest archetype based on key cards
- [ ] Surface "this deck looks like Archetype X — here's how it compares" on deck detail

---

## Phase 5 — Ingestion beyond CSV/manual

Goal: lower the bar for getting a collection into the app.

### 5.1 Plaintext decklist import (PTCG Live format)
- [ ] Parser: paste a TCG Live decklist; map names + set codes to canonical card IDs
- [ ] Show resolution UI when names are ambiguous (multiple printings)
- [ ] Treat as a **deck** import, not a collection import (separate flow)

### 5.2 Image scanning (phase-two; legal review required first)
- [ ] Spike: which OCR/vision API to use (OpenAI vision, AWS Rekognition, third-party)
- [ ] Hybrid pipeline: detect card -> propose top-3 candidate printings with confidence -> user confirms
- [ ] Bulk scan flow: capture many cards, queue for batch resolution
- [ ] Persist scan history so users can re-review past uploads

### 5.3 Bulk import refinements
- [ ] CSV parser: tolerate the actual TCGplayer collection-export format (its column names, not just `name,quantity`)
- [ ] CSV parser: handle quotes, commas-in-names, multi-printing rows
- [ ] Import preview before commit (show what will be added/merged/unresolved, then user confirms)

---

## Phase 6 — Billing & premium gating

Goal: turn this into a freemium product per the deep-research monetization plan.

- [ ] Install `@stripe/stripe-node`; wire `/api/billing/checkout` to create real sessions
- [ ] Wire `/api/billing/webhook` with signature verification + subscription state updates
- [ ] Add Stripe customer portal link for managing subscription
- [ ] Premium-gated features: unlimited saved decks, AI explanations (currently OpenAI-or-template), advanced solver mode, multi-candidate comparison, simulation results, matchup labs
- [ ] Plan switch UX (upgrade / downgrade / cancel) on `/account`
- [ ] Add `/account` page (email, plan, billing, danger zone delete)
- [ ] Trial logic (e.g., 7 days premium for new accounts)

---

## Phase 7 — Quality, observability, scale

- [ ] End-to-end tests with Playwright covering: register -> upload -> generate -> save -> view -> delete
- [ ] Visual regression tests for key pages (optional)
- [ ] Sentry (or equivalent) for error tracking
- [ ] Product analytics (PostHog or similar) — track activation, generate, save, explain, upgrade
- [ ] Per-route latency metrics
- [ ] Background job runner for snapshot syncs and (later) simulations
- [ ] Redis caching layer for hot card searches

---

## Phase 8 — Legal & launch readiness

Per the deep-research report, this is a launch blocker, not cleanup.

- [ ] Original branding pass: make sure the product name + visuals are not confusable with official Pokémon
- [ ] Trademark scan and disclaimer in footer ("not affiliated with The Pokémon Company")
- [ ] Image policy: do we self-host pokemontcg.io images, hotlink, or require user uploads? Document the choice
- [ ] Terms of Service + Privacy Policy pages
- [ ] Cookie/consent banner if shipping to EU
- [ ] Account deletion flow (GDPR/CCPA)
- [ ] Data export flow (download my collection + decks as JSON)
- [ ] Legal review checklist signed off before public launch

---

## Phase 9 — Stretch / phase-two product

- [ ] Expanded format support (with banned-card list)
- [ ] Tournament prep mode: "I'm playing this archetype, give me a target list + sideboard plan"
- [ ] Public deck pages (shareable URLs)
- [ ] Team/club workspaces
- [ ] Coach mode / explanation chat ("why did you cut Iono?")
- [ ] Affiliate-link checkout for missing cards (with a non-TCGplayer fallback given API restrictions)
- [ ] Mobile-optimized capture UI for image ingestion
- [ ] Native app wrapper (Capacitor / Expo) — only if image scanning becomes the wedge

---

## Cross-cutting reminders
- Legality is **always** deterministic. The LLM never decides legality.
- Every legality decision must show a snapshot date.
- Generator output must always be reproducible given the same inputs (seed scoring with stable sort tie-breakers).
- Don't add features the deep research report explicitly warned against (e.g., self-hosting card art without a rights story).
