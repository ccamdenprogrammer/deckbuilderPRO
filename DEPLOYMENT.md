# Deployment

This document records the hosting decision, the SQLite -> Postgres migration
plan, and the production checklist. None of the items here ship by themselves —
they're the recipe a future agent or operator follows when it's time to take
this app off `localhost`.

---

## Hosting target — Vercel + Neon

**Decision:** ship the MVP on Vercel for the Next.js app and Neon for managed
Postgres.

**Why Vercel:**
- Zero-config Next.js App Router support (route handlers, edge middleware,
  image optimisation).
- Built-in log aggregation that consumes the JSON lines emitted by
  `src/lib/log.ts` directly.
- Preview deploys on PRs make the master-todo workflow safer.
- Free tier handles the projected MVP traffic.

**Why Neon (vs Supabase, Railway, RDS):**
- Branchable Postgres — preview deploys can fork the DB, test migrations, and
  throw the branch away.
- Serverless connection pooling, so Next route handlers don't have to manage a
  pool themselves.
- Generous free tier; pricing predictable as the card table grows.

**Trade-offs noted:**
- Vercel's serverless functions cold-start. For the deck generator this is
  fine (sub-second). For the future CP-SAT solver service (Phase 3.4) we'll
  almost certainly run that on a separate provider — Fly.io or Railway — and
  call it from the Next app.
- Vercel's egress costs scale with image traffic. We do not self-host card
  images; we hotlink to pokemontcg.io / assets.pokemon.com. See Phase 8 in
  `MASTER_TODO.md` for the IP/legal review on this.

---

## Required env vars in production

See `.env.example` for the dev set. Production additionally requires:

| Var | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon connection string with `?sslmode=require`. |
| `SESSION_SECRET` | yes | At least 32 bytes. The boot guard in `src/lib/auth.ts` refuses the dev placeholder in `NODE_ENV=production`. |
| `OPENAI_API_KEY` | recommended | Without it, deck explanations fall back to the deterministic template. |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` | when Phase 6 ships | Until then the billing route returns 501. |
| `POKEMON_TCG_API_KEY` | optional | Higher rate limits for the seed job. |

---

## SQLite -> Postgres migration plan

The MVP uses SQLite for fast local iteration. The Prisma schema is already
provider-agnostic at the model level; only the `provider` line needs to change.

### Steps

1. **Spin up a Neon project.** Capture the connection string (with
   `?sslmode=require`). Add it as `DATABASE_URL` in Vercel.
2. **Switch the Prisma provider:**
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
3. **Generate the initial migration:**
   ```bash
   npx prisma migrate dev --name init
   ```
   This produces `prisma/migrations/<timestamp>_init/migration.sql`. Commit
   the entire `prisma/migrations` directory.
4. **Re-seed the card database** against the new Postgres URL:
   ```bash
   DATABASE_URL=<neon-url> npm run db:seed
   ```
   This takes a few minutes for the full Standard pool.
5. **Audit the JSON-encoded fields.** SQLite stores `Card.legalities`,
   `Card.types`, `Card.attacks`, etc. as JSON strings. Postgres has a real
   `jsonb` type. As a follow-up after the migration:
   - Update the Prisma schema to use `Json` for those fields.
   - Update `toCardView` in `src/lib/cards.ts` (the JSON parsers become
     no-ops or are removed).
   - Update any string-match queries — for example, the suggestions route
     uses `legalities: { contains: '"standard":"Legal"' }`. Replace with a
     proper jsonb path query.
6. **Add indexes that matter:**
   - `Card.name` (already indexed)
   - `Card.supertype` (already indexed)
   - `Card.legalities` GIN once it becomes jsonb
   - `UserCard.userId` (already indexed)
   - `Deck.userId` (already indexed)
7. **Run the production smoke test:**
   - Hit `/api/health` from a curl
   - Register a fresh account
   - Upload a small CSV
   - Generate a deck
   - Save and reload it

### What doesn't need to migrate

- `prisma/dev.db` — never copy local SQLite data into prod.
- The seed script is idempotent (`prisma.card.upsert`), so re-seeding is
  safe at any time.

### Known pitfalls

- **JSON-string queries break.** As soon as the schema moves to `jsonb`, the
  `legalities: { contains: '"standard":"Legal"' }` filter in the suggestions
  route stops working. That route needs to be updated in the same PR that
  flips the field type.
- **Bcrypt cost.** Production should keep cost 10 (current default). Don't
  bump in the same PR as the migration — re-hashing is a separate task.
- **Connection limits.** Neon's free tier has a connection cap. The Prisma
  client is already a singleton (`src/lib/db.ts`), but if we add background
  workers (Phase 7) they should each instantiate their own client and
  release it on idle.

---

## Production checklist

When the operator says "we're shipping," walk this list:

- [ ] All Phase 1 items in `MASTER_TODO.md` checked off.
- [ ] Phase 8 (Legal & launch readiness) reviewed by counsel.
- [ ] CI is green on the commit being deployed.
- [ ] `SESSION_SECRET` set, ≥32 bytes, not the dev placeholder.
- [ ] `DATABASE_URL` points at production Neon, not a branch.
- [ ] Card seed has run against the production DB.
- [ ] `/api/health` responds 200.
- [ ] Custom domain configured + HTTPS active.
- [ ] Sentry (or equivalent) configured per Phase 7.
- [ ] Privacy Policy + Terms pages published per Phase 8.
- [ ] Account-deletion flow tested end-to-end per Phase 8.
