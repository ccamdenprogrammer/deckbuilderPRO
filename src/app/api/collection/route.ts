import { z } from "zod";
import { handle, ok, parseJson, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { toCardView } from "@/lib/cards";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const items = await prisma.userCard.findMany({
      where: { userId: user.id },
      include: { card: true },
      orderBy: [{ card: { supertype: "asc" } }, { card: { name: "asc" } }]
    });
    return ok(
      items.map((it) => ({
        id: it.id,
        quantity: it.quantity,
        condition: it.condition,
        card: toCardView(it.card)
      }))
    );
  });
}

const AddBody = z.object({
  cardId: z.string().min(1),
  quantity: z.number().int().min(1).max(60).default(1)
});

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const { cardId, quantity } = await parseJson(req, AddBody);
    const card = await prisma.card.findUnique({ where: { id: cardId } });
    if (!card) throw new ApiError("Unknown card", 404);

    const existing = await prisma.userCard.findUnique({
      where: { userId_cardId: { userId: user.id, cardId } }
    });
    const updated = existing
      ? await prisma.userCard.update({
          where: { id: existing.id },
          data: { quantity: existing.quantity + quantity }
        })
      : await prisma.userCard.create({
          data: { userId: user.id, cardId, quantity }
        });
    return ok({ id: updated.id, quantity: updated.quantity });
  });
}
