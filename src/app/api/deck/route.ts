// List + save endpoints for decks.
import { z } from "zod";
import { handle, ok, parseJson, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";

const FREE_DECK_LIMIT = 1;

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const decks = await prisma.deck.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { cards: true } } }
    });
    return ok(
      decks.map((d) => ({
        id: d.id,
        name: d.name,
        scenario: d.scenario,
        isAiGenerated: d.isAiGenerated,
        createdAt: d.createdAt,
        cardCount: d._count.cards
      }))
    );
  });
}

const SaveBody = z.object({
  name: z.string().min(1).max(120),
  scenario: z.enum(["aggro", "control", "beginner"]),
  isAiGenerated: z.boolean().default(true),
  explanation: z.string().optional(),
  slots: z
    .array(
      z.object({
        cardId: z.string(),
        quantity: z.number().int().min(1).max(60)
      })
    )
    .min(1)
});

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = await parseJson(req, SaveBody);

    const sub = await prisma.subscription.findUnique({ where: { userId: user.id } });
    const plan = sub?.plan ?? "free";
    if (plan === "free") {
      const existing = await prisma.deck.count({ where: { userId: user.id } });
      if (existing >= FREE_DECK_LIMIT) {
        throw new ApiError(
          `Free tier limited to ${FREE_DECK_LIMIT} saved deck. Upgrade to save more.`,
          402
        );
      }
    }

    // Verify all cardIds exist (cheap integrity check).
    const ids = body.slots.map((s) => s.cardId);
    const cards = await prisma.card.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const knownIds = new Set(cards.map((c) => c.id));
    const unknown = ids.filter((id) => !knownIds.has(id));
    if (unknown.length > 0) {
      throw new ApiError(`Unknown cardIds: ${unknown.slice(0, 5).join(", ")}`, 400);
    }

    const deck = await prisma.deck.create({
      data: {
        userId: user.id,
        name: body.name,
        scenario: body.scenario,
        isAiGenerated: body.isAiGenerated,
        explanation: body.explanation,
        cards: {
          create: body.slots.map((s) => ({ cardId: s.cardId, quantity: s.quantity }))
        }
      }
    });
    return ok({ id: deck.id });
  });
}
