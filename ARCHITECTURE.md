# DeckbuilderPRO — Architecture

This doc explains *why* the system is structured the way it is. The detailed feature
list and roadmap live in [`MASTER_TODO.md`](./MASTER_TODO.md). The product research
that motivated these choices is in [`deep-research-report.md`](./deep-research-report.md).

---

## Guiding principle

> **Legality is deterministic. The LLM never decides legality.**

Every architectural decision flows from this. A model can *explain* a deck. It must
never *invent* a card, *override* a copy cap, or *promise* a card is Standard-legal.
That promise has to come from data we control.

---

## Layered design

```
┌────────────────────────────────────────────────────────────┐
│                     UI (Next.js App Router)                │
│   pages: collection, generate, decks, dashboard, upgrade   │
└──────────────────────────┬─────────────────────────────────┘
                           │ JSON over fetch
┌──────────────────────────▼─────────────────────────────────┐
│              API routes (src/app/api/**)                   │
│   thin: auth check, Zod parse, call lib, return ok/fail    │
└────────┬───────────────┬──────────────┬───────────────┬────┘
         │               │              │               │
   ┌─────▼──────┐  ┌─────▼─────┐  ┌─────▼──────┐  ┌─────▼─────┐
   │ auth       │  │ rules     │  │ generator  │  │ explain   │
   │ (jose+bcry)│  │ engine    │  │ (template  │  │ (OpenAI / │
   │            │  │ (Phase 2) │  │  + greedy) │  │ template) │
   └─────┬──────┘  └─────┬─────┘  └─────┬──────┘  └─────┬─────┘
         │               │              │               │
         └───────────────┴──────┬───────┴───────────────┘
                                │
                       ┌────────▼─────────┐
                       │ Prisma + DB      │
                       │ User, Card,      │
                       │ UserCard, Deck,  │
                       │ DeckCard,        │
                       │ Subscription     │
                       └──────────────────┘
```

### Why thin API routes?

Route handlers are deliberately small. They:
1. Authenticate via `requireUser()`.
2. Parse + validate input with Zod (`parseJson`).
3. Call into a library function in `src/lib/**`.
4. Return `ok(data)` or let `handle()` convert thrown `ApiError`s into structured fails.

That keeps the testable logic in libraries (where `vitest` can hit it without booting
Next), and keeps the routes boring.

### Why a deterministic generator instead of "ask GPT for a deck"?

Per the deep-research report:

- **Reproducibility.** Same collection + same scenario → same deck. Required for
  testing, debugging, and trust.
- **Auditability.** Every card in the output has a `reason` string explaining why it
  was picked. The UI shows these directly.
- **Legality.** The generator can be *forced* to obey copy caps, ACE SPEC / Radiant
  1-of rules, and (Phase 2) format legality + bans. An LLM can be coaxed into these
  rules but cannot be guaranteed to follow them.
- **Cost / latency.** Greedy fill over a 1000-card pool runs in ms. An LLM round-trip
  doesn't.

The LLM still has a job: *narrating* the deck the engine produced (`src/lib/explain.ts`).
That job is bounded — the prompt instructs it to never invent cards.

---

## The generator pipeline

Implemented in `src/lib/deck/generator.ts`:

1. **Partition** the user's owned cards into Pokémon / Trainer / Energy buckets.
2. **Score** each card with `scoreCard(card, scenario, synergyBoost)` from
   `src/lib/deck/scoring.ts`. Sub-scores (attackEfficiency, consistency,
   evolutionViability, synergy, rarityWeight, disruption, heal) are weighted
   per scenario in `WEIGHTS`.
3. **Seed** the primary attacker (highest-scoring Pokémon with attacks). Add up to
   4 copies, then walk `evolvesFrom` backwards to pull along the user's evolution
   line.
4. **Boost synergy** for cards sharing types with the seed.
5. **Fill** Pokémon → Trainers → Energy up to scenario-specific ratios
   (`TARGET_RATIOS`).
6. **Pad** to 60 with basic energies, then any remaining copies as a last resort.
7. **Validate** (60 cards, ≥1 Basic, copy caps via `copyLimit()`).

This is the "templates + greedy" stage of the deep-research recommended pipeline:

```
templates → CP-SAT solver → local search → simulation rerank
^^^^^^^^^                                                   
 (current)        ↑              ↑              ↑
                  └─── Phase 3 work ────────────┘
```

Phase 3 plugs in (a) local-search swaps, (b) Monte Carlo opening-hand simulation,
and (c) an optional CP-SAT solver service. The generator interface is stable enough
that those layers can be slotted in without rewriting the API.

---

## Card data model

Prisma's SQLite provider has no JSON column type, so structured fields
(`types`, `attacks`, `abilities`, `weaknesses`, `evolvesTo`, `legalities`) are
JSON-encoded strings on `Card`. The decoded shape is `CardView` from
`src/lib/cards.ts`. **All consumers should use `toCardView(prismaCard)`** instead
of touching raw fields — that's the seam where we'll swap to a Postgres `jsonb`
column without breaking call sites.

`copyLimit(card)` centralises the 4-copy / 1-copy / unlimited-basic-energy rule:

| Card | Limit |
| --- | --- |
| Basic Energy | 60 (effectively unlimited) |
| ACE SPEC, Radiant Pokémon | 1 |
| Everything else | 4 |

Phase 2 will move from "subtype string match" to "tag-based detection from rule
text" so we catch ACE SPECs that aren't tagged in the API data.

---

## Auth model

Cookie-based session JWTs (HS256, 30-day TTL) signed with `SESSION_SECRET`. No
external auth provider; we own the user table and password hashes (bcrypt cost 10).

CSRF protection and rate-limiting are Phase 1.3. The session secret check at boot
is also Phase 1.3 — the dev placeholder must refuse to start in production.

---

## Subscriptions

Single `Subscription` row per user with `plan: "free" | "premium"`. Free tier is
gated to 1 saved deck (see `src/app/api/deck/route.ts`). Stripe is stubbed; the
billing route returns `501` until `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID` are
set. Phase 6 wires up real billing.

---

## Where the LLM sits

`src/lib/explain.ts` calls `gpt-4o-mini` with a structured-output prompt that
returns `{ summary, howItWorks, earlyGame, weaknesses }`. The model is told:

- Never invent cards.
- Output JSON only.
- Treat the deck and counts as ground truth.

If `OPENAI_API_KEY` is missing, the same shape is generated deterministically from
the generator's metadata (`templateExplanation`). The UI badges the source so the
user can tell.

The LLM does **not**:
- Decide if a card is legal.
- Decide what's in the deck.
- Resolve ambiguous card scans (Phase 5 will surface candidates and let the user
  pick — never silently override).

---

## Data sources

| Source | Role | Caveats |
| --- | --- | --- |
| pokemontcg.io | Card metadata + images, dev seed | Unofficial. Their terms call price + legality fields *informational only*. We treat them as a cache, not authority. |
| Official Play! Pokémon resources | Phase 2 authority for legality, rotation, bans, errata | No public JSON API; we'll maintain a curated snapshot file and refresh it on rotation announcements. |
| Limitless TCG | Phase 4 meta + matchup data | Unofficial. Used for `counter` mode and matchup EV only. |
| TCGplayer | Phase 6 affiliate links | Their API is currently closed to new access; affiliate links are the safe path. |

---

## What this architecture explicitly is NOT (yet)

- It is **not** a microservice mesh. Everything except possibly the future CP-SAT
  solver service runs in one Next.js app.
- It does **not** persist legality snapshots — yet (Phase 2).
- It does **not** simulate openings or matchups — yet (Phase 3, Phase 4).
- It does **not** ingest images — yet (Phase 5, requires a legal review first).

When in doubt, default to the simpler design. The deep research report's bottom line
is that the moat is *fidelity* (correct legality, honest ownership-aware optimization,
good explanations), not infrastructure cleverness.
