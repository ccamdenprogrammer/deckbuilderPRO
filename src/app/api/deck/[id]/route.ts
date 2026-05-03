import { z } from "zod";
import { handle, ok, parseJson, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { toCardView } from "@/lib/cards";

export async function GET(_req: Request, ctx: { params: { id: string } }) {
  return handle(async () => {
    const user = await requireUser();
    const deck = await prisma.deck.findUnique({
      where: { id: ctx.params.id },
      include: { cards: { include: { card: true } } }
    });
    if (!deck || deck.userId !== user.id) throw new ApiError("Not found", 404);

    return ok({
      id: deck.id,
      name: deck.name,
      scenario: deck.scenario,
      isAiGenerated: deck.isAiGenerated,
      explanation: deck.explanation,
      createdAt: deck.createdAt,
      slots: deck.cards.map((c) => ({
        quantity: c.quantity,
        card: toCardView(c.card)
      }))
    });
  });
}

const PatchBody = z.object({
  name: z.string().min(1).max(120).optional(),
  slots: z
    .array(
      z.object({
        cardId: z.string(),
        quantity: z.number().int().min(1).max(60)
      })
    )
    .min(1)
    .optional()
});

export async function PATCH(req: Request, ctx: { params: { id: string } }) {
  return handle(async () => {
    const user = await requireUser();
    const deck = await prisma.deck.findUnique({ where: { id: ctx.params.id } });
    if (!deck || deck.userId !== user.id) throw new ApiError("Not found", 404);

    const body = await parseJson(req, PatchBody);

    if (body.slots) {
      const ids = body.slots.map((s) => s.cardId);
      const known = await prisma.card.findMany({
        where: { id: { in: ids } },
        select: { id: true }
      });
      const knownIds = new Set(known.map((k) => k.id));
      const unknown = ids.filter((id) => !knownIds.has(id));
      if (unknown.length > 0) {
        throw new ApiError(`Unknown cardIds: ${unknown.slice(0, 5).join(", ")}`, 400);
      }
    }

    // Atomic swap: delete existing slot rows, insert the new ones, plus name update.
    await prisma.$transaction(async (tx) => {
      if (body.slots) {
        await tx.deckCard.deleteMany({ where: { deckId: deck.id } });
        await tx.deckCard.createMany({
          data: body.slots.map((s) => ({
            deckId: deck.id,
            cardId: s.cardId,
            quantity: s.quantity
          }))
        });
      }
      if (body.name) {
        await tx.deck.update({ where: { id: deck.id }, data: { name: body.name } });
      }
    });

    return ok({ id: deck.id });
  });
}

export async function DELETE(_req: Request, ctx: { params: { id: string } }) {
  return handle(async () => {
    const user = await requireUser();
    const deck = await prisma.deck.findUnique({ where: { id: ctx.params.id } });
    if (!deck || deck.userId !== user.id) throw new ApiError("Not found", 404);
    await prisma.deck.delete({ where: { id: deck.id } });
    return ok({ deleted: true });
  });
}
