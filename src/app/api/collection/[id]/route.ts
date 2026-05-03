import { z } from "zod";
import { handle, ok, parseJson, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";

const PatchBody = z.object({
  quantity: z.number().int().min(0).max(60)
});

export async function PATCH(req: Request, ctx: { params: { id: string } }) {
  return handle(async () => {
    const user = await requireUser();
    const { quantity } = await parseJson(req, PatchBody);
    const owned = await prisma.userCard.findUnique({ where: { id: ctx.params.id } });
    if (!owned || owned.userId !== user.id) throw new ApiError("Not found", 404);
    if (quantity === 0) {
      await prisma.userCard.delete({ where: { id: owned.id } });
      return ok({ deleted: true });
    }
    const updated = await prisma.userCard.update({
      where: { id: owned.id },
      data: { quantity }
    });
    return ok({ id: updated.id, quantity: updated.quantity });
  });
}

export async function DELETE(_req: Request, ctx: { params: { id: string } }) {
  return handle(async () => {
    const user = await requireUser();
    const owned = await prisma.userCard.findUnique({ where: { id: ctx.params.id } });
    if (!owned || owned.userId !== user.id) throw new ApiError("Not found", 404);
    await prisma.userCard.delete({ where: { id: owned.id } });
    return ok({ deleted: true });
  });
}
