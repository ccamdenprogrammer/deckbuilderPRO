// Cookie-based session auth using HS256 JWTs (jose).
// Sessions are 30-day; rotate by re-issuing on login. Logout clears the cookie.

import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import type { User } from "@prisma/client";

const COOKIE_NAME = "dbpro_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const DEV_PLACEHOLDER = "dev-only-change-me-please-use-32-bytes";
const MIN_SECRET_BYTES = 32;

function secret(): Uint8Array {
  const raw = process.env.SESSION_SECRET ?? DEV_PLACEHOLDER;

  // Production guard. Refuse to issue/verify sessions with the dev placeholder
  // or a too-short secret — both make session forgery cheap. We throw rather
  // than fall back silently so the failure is visible during smoke tests
  // instead of compromising real user data.
  if (process.env.NODE_ENV === "production") {
    if (raw === DEV_PLACEHOLDER) {
      throw new Error(
        "SESSION_SECRET is the dev placeholder in production. Generate one with `openssl rand -base64 32` and set it before deploying."
      );
    }
    if (Buffer.byteLength(raw, "utf8") < MIN_SECRET_BYTES) {
      throw new Error(
        `SESSION_SECRET must be at least ${MIN_SECRET_BYTES} bytes in production. Got ${Buffer.byteLength(raw, "utf8")} bytes.`
      );
    }
  }
  return new TextEncoder().encode(raw);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function createSession(userId: string): Promise<string> {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret());

  cookies().set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_TTL_SECONDS,
    path: "/"
  });
  return token;
}

export function clearSession() {
  cookies().set(COOKIE_NAME, "", { maxAge: 0, path: "/" });
}

export async function getCurrentUser(): Promise<User | null> {
  const c = cookies().get(COOKIE_NAME);
  if (!c?.value) return null;
  try {
    const { payload } = await jwtVerify(c.value, secret());
    const userId = payload.sub;
    if (typeof userId !== "string") return null;
    return prisma.user.findUnique({ where: { id: userId } });
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    const err = new Error("Unauthorized");
    (err as Error & { status: number }).status = 401;
    throw err;
  }
  return user;
}
