import { handle, ok } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  return handle(async () => {
    const user = await getCurrentUser();
    if (!user) return ok(null);
    const sub = await prisma.subscription.findUnique({ where: { userId: user.id } });
    return ok({
      id: user.id,
      email: user.email,
      plan: sub?.plan ?? "free",
      status: sub?.status ?? "active"
    });
  });
}
