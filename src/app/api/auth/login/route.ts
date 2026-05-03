import { z } from "zod";
import { handle, ok, parseJson, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { authLimiter, clientKey } from "@/lib/rate-limit";

const Body = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export async function POST(req: Request) {
  return handle(async () => {
    if (!authLimiter.take(clientKey(req))) {
      throw new ApiError("Too many login attempts. Please wait a minute.", 429);
    }
    const { email, password } = await parseJson(req, Body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new ApiError("Invalid credentials", 401);
    const ok_ = await verifyPassword(password, user.passwordHash);
    if (!ok_) throw new ApiError("Invalid credentials", 401);
    await createSession(user.id);
    return ok({ id: user.id, email: user.email });
  });
}
