/* Seed a demo user with a sample collection.
 *
 *   npm run db:seed:demo
 *
 * Idempotent — re-running will leave existing data alone but ensure the user
 * exists and has a reasonable Standard-legal collection (≥120 cards). The
 * collection picks high-scoring cards across supertypes so the deck generator
 * can produce a decent 60-card output without manual upload.
 *
 * Login with: demo@deckbuilderpro.local / demo-password-123
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_EMAIL = "demo@deckbuilderpro.local";
const DEMO_PASSWORD = "demo-password-123";

async function main() {
  const total = await prisma.card.count();
  if (total === 0) {
    throw new Error(
      "No cards in DB. Run `npm run db:seed` first to populate the card database."
    );
  }

  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  const user = existing
    ? existing
    : await prisma.user.create({
        data: {
          email: DEMO_EMAIL,
          passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
          subscription: { create: { plan: "free", status: "active" } }
        }
      });

  console.log(existing ? `→ Reusing demo user ${user.id}` : `→ Created demo user ${user.id}`);

  // Pull a balanced sample of Standard-legal cards. We want enough material
  // for the generator to fill a 60-card deck under any scenario, so we ensure
  // ~30 Pokémon, ~50 Trainers (with a couple of Supporters), and 30 basic energies.

  const pokemon = await prisma.card.findMany({
    where: {
      supertype: "Pokémon",
      legalities: { contains: '"standard":"Legal"' },
      subtype: { contains: "Basic" }
    },
    take: 30,
    orderBy: { name: "asc" }
  });

  const trainers = await prisma.card.findMany({
    where: {
      supertype: "Trainer",
      legalities: { contains: '"standard":"Legal"' }
    },
    take: 50,
    orderBy: { name: "asc" }
  });

  const energies = await prisma.card.findMany({
    where: {
      supertype: "Energy",
      OR: [
        { subtype: { contains: "Basic" } },
        { name: { contains: "Energy" } }
      ]
    },
    take: 8,
    orderBy: { name: "asc" }
  });

  console.log(
    `  found ${pokemon.length} Pokémon, ${trainers.length} Trainers, ${energies.length} Energy types`
  );

  let added = 0;
  let skipped = 0;

  // Helper that upserts a UserCard at the requested quantity, bumping if it
  // already exists. We deliberately do NOT increment past the requested
  // quantity on rerun so the seed stays idempotent.
  async function ensure(cardId: string, quantity: number) {
    const existing = await prisma.userCard.findUnique({
      where: { userId_cardId: { userId: user.id, cardId } }
    });
    if (existing) {
      if (existing.quantity < quantity) {
        await prisma.userCard.update({
          where: { id: existing.id },
          data: { quantity }
        });
        added++;
      } else {
        skipped++;
      }
    } else {
      await prisma.userCard.create({
        data: { userId: user.id, cardId, quantity }
      });
      added++;
    }
  }

  for (const p of pokemon) await ensure(p.id, 4);
  for (const t of trainers) await ensure(t.id, 4);
  for (const e of energies) await ensure(e.id, 20);

  console.log(`✔ Demo collection ready: +${added} new entries, ${skipped} unchanged.`);
  console.log(`\nLogin:`);
  console.log(`  email:    ${DEMO_EMAIL}`);
  console.log(`  password: ${DEMO_PASSWORD}`);

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
