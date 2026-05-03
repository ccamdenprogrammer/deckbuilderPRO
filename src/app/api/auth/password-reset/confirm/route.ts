// POST /api/auth/password-reset/confirm { token, password }
//
// Validates the token (must exist, not be expired, not be used), updates the
// user's password hash, marks the token used, and issues a fresh session.

import { z } from "zod";
import crypto from "node:crypto";
import { handle, ok, parseJson, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { hashPassword, createSession } from "@/lib/auth";
import { authLimiter, clientKey } from "@/lib/rate-limit";

const Body = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(8).max(200)
});

export async function POST(req: Request) {
  return handle(async () => {
    if (!authLimiter.take(clientKey(req))) {
      throw new ApiError("Too many attempts. Please wait a minute.", 429);
    }
    const { token, password } = await parseJson(req, Body);
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash }
    });
    if (!record) throw new ApiError("Invalid or expired token", 400);
    if (record.usedAt) throw new ApiError("This reset link has already been used", 400);
    if (record.expiresAt < new Date()) throw new ApiError("This reset link has expired", 400);

    const newHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash: newHash }
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() }
      })
    ]);

    // Issue a fresh session so the user is logged in after reset.
    await createSession(record.userId);
    return ok({ reset: true });
  });
}
