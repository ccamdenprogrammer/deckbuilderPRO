// CSV upload — flexible parsing.
//
// Accepts either:
//   1. CSV with columns name,quantity[,set]
//   2. JSON array: [{ "name": "Pikachu", "count": 4 }, ...]
//
// We do a fuzzy lookup on Card.name (case-insensitive). When multiple matches
// exist, we pick the most recent printing (highest setId lexically). The
// response includes per-row status so the UI can flag unresolved rows.

import { handle, ok, ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parse } from "csv-parse/sync";
import { uploadLimiter, clientKey } from "@/lib/rate-limit";

interface InputRow {
  name: string;
  quantity: number;
  setHint?: string;
}

interface RowResult {
  input: InputRow;
  status: "added" | "merged" | "unresolved" | "skipped";
  cardId?: string;
  reason?: string;
}

function parseRows(raw: string): InputRow[] {
  const trimmed = raw.trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr
      .map((r: Record<string, unknown>): InputRow | null => {
        const name = String(r.name ?? r.Name ?? "").trim();
        const qty = parseInt(String(r.count ?? r.quantity ?? r.qty ?? "1"), 10);
        if (!name || !qty || qty < 1) return null;
        const setHint = (r.set ?? r.setName) as string | undefined;
        return { name, quantity: qty, setHint };
      })
      .filter((x: InputRow | null): x is InputRow => x !== null);
  }
  // CSV.
  const records = parse(trimmed, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true
  }) as Record<string, string>[];
  return records
    .map((r): InputRow | null => {
      const name = (r.name ?? r.Name ?? r.card ?? "").trim();
      const q = parseInt(r.quantity ?? r.count ?? r.qty ?? "1", 10);
      if (!name || !q || q < 1) return null;
      const setHint = (r.set ?? r.setName ?? "").trim() || undefined;
      return { name, quantity: q, setHint };
    })
    .filter((x: InputRow | null): x is InputRow => x !== null);
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    if (!uploadLimiter.take(clientKey(req, user.id))) {
      throw new ApiError("Too many uploads. Please wait a minute.", 429);
    }
    const text = await req.text();
    if (!text) throw new ApiError("Empty body", 400);

    let rows: InputRow[];
    try {
      rows = parseRows(text);
    } catch (err) {
      throw new ApiError(`Could not parse upload: ${(err as Error).message}`, 400);
    }
    if (rows.length === 0) throw new ApiError("No rows recognized in upload", 400);

    const results: RowResult[] = [];
    for (const row of rows) {
      const candidates = await prisma.card.findMany({
        where: { name: row.name },
        orderBy: { setId: "desc" },
        take: 5
      });

      let candidate = candidates[0];
      if (row.setHint && candidates.length > 1) {
        const better = candidates.find((c) =>
          (c.setName ?? "").toLowerCase().includes(row.setHint!.toLowerCase())
        );
        if (better) candidate = better;
      }

      if (!candidate) {
        // Try contains match as fallback.
        const fuzzy = await prisma.card.findFirst({
          where: { name: { contains: row.name } },
          orderBy: { setId: "desc" }
        });
        if (!fuzzy) {
          results.push({ input: row, status: "unresolved", reason: "No match in card DB" });
          continue;
        }
        candidate = fuzzy;
      }

      const existing = await prisma.userCard.findUnique({
        where: { userId_cardId: { userId: user.id, cardId: candidate.id } }
      });
      if (existing) {
        await prisma.userCard.update({
          where: { id: existing.id },
          data: { quantity: existing.quantity + row.quantity }
        });
        results.push({ input: row, status: "merged", cardId: candidate.id });
      } else {
        await prisma.userCard.create({
          data: { userId: user.id, cardId: candidate.id, quantity: row.quantity }
        });
        results.push({ input: row, status: "added", cardId: candidate.id });
      }
    }

    const summary = {
      total: results.length,
      added: results.filter((r) => r.status === "added").length,
      merged: results.filter((r) => r.status === "merged").length,
      unresolved: results.filter((r) => r.status === "unresolved").length
    };
    return ok({ summary, results });
  });
}
