// GET /api/cards/search?q=pikachu&limit=20
// Local DB search; used by the collection manager autocomplete.

import { handle, ok } from "@/lib/api";
import { prisma } from "@/lib/db";

export async function GET(req: Request) {
  return handle(async () => {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const limit = Math.min(50, parseInt(url.searchParams.get("limit") ?? "20", 10) || 20);
    if (q.length < 2) return ok([]);
    const cards = await prisma.card.findMany({
      where: { name: { contains: q } },
      orderBy: [{ name: "asc" }],
      take: limit,
      select: {
        id: true,
        name: true,
        supertype: true,
        subtype: true,
        setName: true,
        number: true,
        imageSmall: true
      }
    });
    return ok(cards);
  });
}
