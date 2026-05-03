import { z } from "zod";
import { handle, ok, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { explainDeck } from "@/lib/explain";

const Body = z.object({
  deckName: z.string().min(1),
  scenario: z.enum(["aggro", "control", "beginner"]),
  strategy: z.object({
    primaryAttacker: z.string().optional(),
    types: z.array(z.string()).default([]),
    notes: z.array(z.string()).default([])
  }),
  pokemonCount: z.number().int().nonnegative(),
  trainerCount: z.number().int().nonnegative(),
  energyCount: z.number().int().nonnegative(),
  totalCards: z.number().int().nonnegative(),
  warnings: z.array(z.string()).default([]),
  slots: z
    .array(
      z.object({
        name: z.string(),
        supertype: z.string(),
        quantity: z.number().int().min(1),
        reason: z.string()
      })
    )
    .min(1)
});

export async function POST(req: Request) {
  return handle(async () => {
    await requireUser();
    const body = await parseJson(req, Body);
    const explanation = await explainDeck(body);
    return ok(explanation);
  });
}
