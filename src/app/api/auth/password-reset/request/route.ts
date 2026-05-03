// POST /api/auth/password-reset/request { email }
//
// Always returns 200 — we never disclose whether an email is registered. If a
// user matches, a token is created and emailed (in dev: logged to the
// console). The token is hashed before storage so a DB leak doesn't expose
// usable reset links.

import { z } from "zod";
import crypto from "node:crypto";
import { handle, ok, parseJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { authLimiter, clientKey } from "@/lib/rate-limit";
import { log } from "@/lib/log";

const Body = z.object({
  email: z.string().email()
});

const TOKEN_BYTES = 32;
const TOKEN_TTL_MINUTES = 30;

function generateToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  return { token, tokenHash };
}

function resetUrl(req: Request, token: string): string {
  const url = new URL(req.url);
  return `${url.origin}/reset-password?token=${encodeURIComponent(token)}`;
}

export async function POST(req: Request) {
  return handle(async () => {
    if (!authLimiter.take(clientKey(req))) {
      // Always return ok-shaped 200 even on rate limit so we don't expose
      // whether the email exists. The 429 itself is a probe channel; we'd
      // rather burn a token slot than leak existence here.
      return ok({ requested: true });
    }

    const { email } = await parseJson(req, Body);
    const user = await prisma.user.findUnique({ where: { email } });

    if (user) {
      const { token, tokenHash } = generateToken();
      const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60_000);
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt }
      });
      try {
        await mailer.send({
          to: user.email,
          subject: "Reset your DeckbuilderPRO password",
          text: `Click this link to reset your password (expires in ${TOKEN_TTL_MINUTES} minutes):\n\n${resetUrl(req, token)}\n\nIf you didn't request this, you can ignore this email.`
        });
      } catch (err) {
        log.error("password-reset.mail-failed", { err });
      }
    }
    // Constant-time-ish: always respond the same way.
    return ok({ requested: true });
  });
}
