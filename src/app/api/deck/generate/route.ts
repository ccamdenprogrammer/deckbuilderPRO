// POST /api/deck/generate { scenario }
// Reads the user's collection and runs the generator. Does NOT save to DB.
// Also returns up to 5 "cards you don't own that would most help" suggestions.

import { z } from "zod";
import { handle, ok, parseJson, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { toCardView } from "@/lib/cards";
import { generateDeck, type OwnedCard } from "@/lib/deck/generator";
import { suggestMissingCards } from "@/lib/deck/suggestions";
import { generateLimiter, clientKey } from "@/lib/rate-limit";

const Body = z.object({
  scenario: z.enum(["aggro", "control", "beginner"])
});

// Hard cap on candidate pool size for missing-card suggestions. The Standard
// pool is ~3000 cards, but ranking all of them on every request is wasteful;
// pulling a name-distinct sample keeps the latency budget reasonable.
const SUGGESTION_POOL_LIMIT = 1500;

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    if (!generateLimiter.take(clientKey(req, user.id))) {
      throw new ApiError("Too many deck generations. Please wait a minute.", 429);
    }
    const { scenario } = await parseJson(req, Body);

    const owned = await prisma.userCard.findMany({
      where: { userId: user.id },
      include: { card: true }
    });

    const pool: OwnedCard[] = owned.map((oc) => ({
      card: toCardView(oc.card),
      quantity: oc.quantity
    }));

    const deck = generateDeck(pool, scenario, { format: "standard" });

    // Suggestions: pull Standard-legal candidates from the DB and pick top 5.
    const candidates = await prisma.card.findMany({
      where: { legalities: { contains: '"standard":"Legal"' } },
      take: SUGGESTION_POOL_LIMIT,
      orderBy: { name: "asc" }
    });
    const suggestions = suggestMissingCards(
      pool,
      candidates.map(toCardView),
      scenario,
      deck,
      { count: 5, format: "standard" }
    );

    return ok({
      scenario: deck.scenario,
      totalCards: deck.totalCards,
      pokemonCount: deck.pokemonCount,
      trainerCount: deck.trainerCount,
      energyCount: deck.energyCount,
      warnings: deck.warnings,
      strategy: deck.strategy,
      slots: deck.slots.map((s) => ({
        cardId: s.card.id,
        name: s.card.name,
        supertype: s.card.supertype,
        subtype: s.card.subtype,
        imageSmall: s.card.imageSmall,
        quantity: s.quantity,
        reason: s.reason
      })),
      suggestions
    });
  });
}
