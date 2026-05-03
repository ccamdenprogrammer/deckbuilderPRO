// GET /api/health
// Lightweight liveness + DB ping. No auth.
// Returns 200 with { status, db, version, timestamp } when the DB responds,
// 503 otherwise. Used by uptime checks and load balancers.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  let db: "ok" | "fail" = "ok";
  let dbError: string | undefined;

  try {
    await prisma.$queryRawUnsafe("SELECT 1");
  } catch (err) {
    db = "fail";
    dbError = (err as Error).message;
  }

  const body = {
    status: db === "ok" ? "ok" : "degraded",
    db,
    dbError,
    version: process.env.npm_package_version ?? "0.0.0",
    timestamp: new Date().toISOString(),
    latencyMs: Date.now() - startedAt
  };

  return NextResponse.json(body, { status: db === "ok" ? 200 : 503 });
}
