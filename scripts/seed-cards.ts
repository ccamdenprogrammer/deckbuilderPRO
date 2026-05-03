/* Seed local DB with cards from the public Pokémon TCG API.
 *
 * Strategy: pull recent Standard-legal sets in pages of 250. The free API
 * is rate-limited but generous enough for a seed run.
 *
 *   npm run db:push   # create schema
 *   npm run db:seed   # populate cards
 *
 * Re-running is safe; we upsert by id.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const API = "https://api.pokemontcg.io/v2";
const PAGE_SIZE = 250;

interface ApiCard {
  id: string;
  name: string;
  supertype: string;
  subtypes?: string[];
  hp?: string;
  types?: string[];
  evolvesFrom?: string;
  evolvesTo?: string[];
  abilities?: Array<{ name: string; text?: string; type?: string }>;
  attacks?: Array<{
    name: string;
    cost?: string[];
    damage?: string;
    text?: string;
    convertedEnergyCost?: number;
  }>;
  weaknesses?: Array<{ type: string; value: string }>;
  retreatCost?: string[];
  set?: { id: string; name: string };
  number?: string;
  rarity?: string;
  images?: { small?: string; large?: string };
  regulationMark?: string;
  legalities?: { standard?: string; expanded?: string; unlimited?: string };
}

interface ApiResponse {
  data: ApiCard[];
  page: number;
  pageSize: number;
  count: number;
  totalCount: number;
}

const headers: Record<string, string> = {};
if (process.env.POKEMON_TCG_API_KEY) {
  headers["X-Api-Key"] = process.env.POKEMON_TCG_API_KEY;
}

async function fetchPage(query: string, page: number): Promise<ApiResponse> {
  const url = `${API}/cards?q=${encodeURIComponent(query)}&pageSize=${PAGE_SIZE}&page=${page}&orderBy=set.releaseDate,number`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as ApiResponse;
}

function mapCard(c: ApiCard) {
  const hp = c.hp && /^\d+$/.test(c.hp) ? parseInt(c.hp, 10) : null;
  const retreatCost = c.retreatCost ? c.retreatCost.length : null;
  const subtype = c.subtypes && c.subtypes.length > 0 ? c.subtypes.join(", ") : null;

  return {
    id: c.id,
    name: c.name,
    supertype: c.supertype,
    subtype,
    hp,
    types: c.types ? JSON.stringify(c.types) : null,
    evolvesFrom: c.evolvesFrom ?? null,
    evolvesTo: c.evolvesTo ? JSON.stringify(c.evolvesTo) : null,
    abilities: c.abilities ? JSON.stringify(c.abilities) : null,
    attacks: c.attacks ? JSON.stringify(c.attacks) : null,
    weaknesses: c.weaknesses ? JSON.stringify(c.weaknesses) : null,
    retreatCost,
    setName: c.set?.name ?? null,
    setId: c.set?.id ?? null,
    number: c.number ?? null,
    rarity: c.rarity ?? null,
    imageSmall: c.images?.small ?? null,
    imageLarge: c.images?.large ?? null,
    regulationMark: c.regulationMark ?? null,
    legalities: c.legalities ? JSON.stringify(c.legalities) : null
  };
}

async function ingest(query: string, label: string, maxPages = 8) {
  console.log(`\n→ Ingesting ${label} (${query})`);
  let total = 0;
  for (let page = 1; page <= maxPages; page++) {
    let resp: ApiResponse;
    try {
      resp = await fetchPage(query, page);
    } catch (err) {
      console.error(`  page ${page} failed:`, err);
      break;
    }
    if (resp.data.length === 0) break;

    // Sequential upserts keep memory low; batch by 50 for throughput.
    const chunks: ApiCard[][] = [];
    for (let i = 0; i < resp.data.length; i += 50) {
      chunks.push(resp.data.slice(i, i + 50));
    }
    for (const chunk of chunks) {
      await Promise.all(
        chunk.map((c) => {
          const data = mapCard(c);
          return prisma.card.upsert({
            where: { id: c.id },
            create: data,
            update: data
          });
        })
      );
    }
    total += resp.data.length;
    console.log(`  page ${page}: +${resp.data.length} (running total ${total})`);
    if (page * PAGE_SIZE >= resp.totalCount) break;
  }
  console.log(`  ${label}: ${total} cards`);
}

async function main() {
  // Standard-legal Pokémon, Trainers, and Energies.
  await ingest("legalities.standard:legal", "Standard-legal cards", 12);
  console.log("\n✔ Seed complete.");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
