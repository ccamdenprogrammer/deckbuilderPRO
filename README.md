# DeckbuilderPRO

A portfolio-aware Pokémon TCG deck-generation app. Upload your collection (CSV, JSON,
or manual entry), pick a scenario (aggro / control / beginner), and the app builds a
legal 60-card deck out of the cards you actually own — with an AI-generated strategy
write-up.

This is **not** a CRUD app. The core is a deterministic rules engine + scoring +
template-then-greedy generator, with the LLM used only for narration. See
[`ARCHITECTURE.md`](./ARCHITECTURE.md) for the design and
[`MASTER_TODO.md`](./MASTER_TODO.md) for what's done and what's next.

---

## Stack

- **Next.js 14** (App Router) + TypeScript
- **Tailwind CSS** for styling
- **Prisma** ORM with **SQLite** locally (Postgres is the production target — see Phase 1.2 in MASTER_TODO)
- **bcryptjs + jose** for cookie-based JWT sessions
- **Zod** for request validation
- **OpenAI** (`gpt-4o-mini`) for deck explanations, with a deterministic template fallback when no API key is set

---

## Quickstart

```bash
# 1. Install
npm install

# 2. Configure env
cp .env.example .env
# Edit .env. The only one strictly required for local dev is DATABASE_URL.

# 3. Create the SQLite schema
npm run db:push

# 4. Seed cards from the public Pokémon TCG API (~3000 Standard-legal cards)
npm run db:seed

# 5. Run
npm run dev
# → http://localhost:3000
```

Register an account, drop a CSV like `name,quantity\nPikachu,4` into the Collection
page, then go to Generate.

---

## Environment variables

| Var | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Prisma connection string. SQLite locally (`file:./dev.db`), Postgres in prod. |
| `SESSION_SECRET` | yes for prod | HS256 secret for session JWTs. **Must not be the dev placeholder in production.** |
| `OPENAI_API_KEY` | no | Enables real AI deck explanations. Without it, the server returns a deterministic template. |
| `POKEMON_TCG_API_KEY` | no | Higher rate limits when seeding cards. The seed works without it. |
| `STRIPE_SECRET_KEY` | no (until billing ships) | Phase 6. Currently the billing route returns 501 if unset. |
| `STRIPE_PRICE_ID` | no (until billing ships) | Phase 6. |

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Next dev server |
| `npm run build` | Prisma generate + Next build |
| `npm run start` | Production server |
| `npm run lint` | Next ESLint |
| `npm run db:push` | Apply Prisma schema to the DB |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:seed` | Pull Standard-legal cards from pokemontcg.io into the local DB |
| `npm run db:studio` | Prisma Studio GUI |
| `npm test` | Run the vitest suite (added in Phase 1.4) |

---

## Project layout

```
prisma/
  schema.prisma       # User / Card / UserCard / Deck / DeckCard / Subscription
  dev.db              # local SQLite (gitignored)
scripts/
  seed-cards.ts       # pokemontcg.io ingestion
src/
  app/                # Next App Router pages + API routes
    api/              # auth, collection, cards/search, deck (generate/explain/CRUD), billing, health
    collection/, decks/, generate/, dashboard/, login/, register/, upgrade/
  components/
    Header.tsx
  lib/
    api.ts            # ok/fail/handle, Zod parser, ApiError
    auth.ts           # bcrypt + jose JWT session helpers
    cards.ts          # CardView, isBasicEnergy, copyLimit (ACE SPEC / Radiant 1-of)
    db.ts             # PrismaClient singleton
    explain.ts        # OpenAI + deterministic template fallback
    deck/
      generator.ts    # template + greedy fill
      scoring.ts      # scenario weights and sub-scores
```

---

## Workflow for AI agents

This repo uses a structured "master todo + completion summaries" workflow. Every
working session starts by reading [`STARTUP_PROMPT.md`](./STARTUP_PROMPT.md) and
[`MASTER_TODO.md`](./MASTER_TODO.md). Items are checked off in `MASTER_TODO.md` with
a dated summary block underneath. See `STARTUP_PROMPT.md` for the full protocol.

---

## Deployment

Not yet wired up — see Phase 1.6 in `MASTER_TODO.md`. Vercel + a managed Postgres
(Neon / Supabase) is the planned target.

---

## License & legal

This project is a **community/portfolio tool**. It is not affiliated with, sponsored
by, or endorsed by The Pokémon Company International or Nintendo. Card data is
fetched from the public pokemontcg.io API; all card names, images, and rules are
property of their respective owners. See Phase 8 in `MASTER_TODO.md` for the full
launch-readiness legal checklist.
