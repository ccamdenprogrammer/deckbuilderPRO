import { z } from "zod";
import { handle, ok, parseJson, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
import { authLimiter, clientKey } from "@/lib/rate-limit";

const Body = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200)
});

export async function POST(req: Request) {
  return handle(async () => {
    if (!authLimiter.take(clientKey(req))) {
      throw new ApiError("Too many registration attempts. Please wait a minute.", 429);
    }
    const { email, password } = await parseJson(req, Body);
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new ApiError("Email already registered", 409);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        subscription: { create: { plan: "free", status: "active" } }
      }
    });

    await createSession(user.id);
    return ok({ id: user.id, email: user.email });
  });
}
