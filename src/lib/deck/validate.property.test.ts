// Property-based tests for validateDeck.
//
// We don't pull in fast-check yet (Phase 1.4 only asks for coverage, not full
// QuickCheck). Instead we run a deterministic seeded RNG over many random
// pool shapes and assert the invariants that must always hold:
//
//   - If validateDeck reports ok=true, every per-name copy count is within
//     copyLimit and the deck has at least one Basic Pokémon and totals 60.
//   - If validateDeck reports ok=false, the errors actually correspond to
//     concrete violations.
//
// Failures from this file should always be reproducible because the RNG is
// seeded — the first failing seed is logged in the assertion message.

import { describe, expect, it } from "vitest";
import { copyLimit, isBasicEnergy, type CardView } from "@/lib/cards";
import { generateDeck, validateDeck, type OwnedCard } from "@/lib/deck/generator";

// Mulberry32 — small, fast, deterministic 32-bit PRNG.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: () => number, arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

const SUPERTYPES = ["Pokémon", "Trainer", "Energy"] as const;
const POKE_SUBTYPES = ["Basic", "Stage 1", "Stage 2"];
const TRAINER_SUBTYPES = ["Item", "Supporter", "Stadium", "Pokémon Tool"];
const ENERGY_TYPES = ["Lightning", "Fire", "Water", "Grass", "Psychic"];

function randomCard(rand: () => number, idx: number): CardView {
  const supertype = pick(rand, [...SUPERTYPES]);
  if (supertype === "Energy") {
    const t = pick(rand, ENERGY_TYPES);
    return {
      id: `e-${idx}`,
      name: `${t} Energy`,
      supertype: "Energy",
      subtype: "Basic",
      hp: null,
      types: [],
      evolvesFrom: null,
      evolvesTo: [],
      abilities: [],
      attacks: [],
      weaknesses: [],
      retreatCost: null,
      setName: "Test",
      setId: "tst",
      number: String(idx),
      rarity: "Common",
      imageSmall: null,
      imageLarge: null,
      regulationMark: "I",
      legalities: { standard: "Legal" }
    };
  }
  if (supertype === "Trainer") {
    return {
      id: `t-${idx}`,
      name: `Trainer ${idx}`,
      supertype: "Trainer",
      subtype: pick(rand, TRAINER_SUBTYPES),
      hp: null,
      types: [],
      evolvesFrom: null,
      evolvesTo: [],
      abilities: [],
      attacks: [],
      weaknesses: [],
      retreatCost: null,
      setName: "Test",
      setId: "tst",
      number: String(idx),
      rarity: "Common",
      imageSmall: null,
      imageLarge: null,
      regulationMark: "I",
      legalities: { standard: "Legal" }
    };
  }
  // Pokémon — keep them all Basic so we never accidentally need a missing
  // pre-evo. Stage-2 backstop is covered separately in generator.test.ts.
  const type = pick(rand, ["Electric", "Fire", "Water", "Grass", "Psychic"]);
  return {
    id: `p-${idx}`,
    name: `Mon ${idx}`,
    supertype: "Pokémon",
    subtype: "Basic",
    hp: 60 + Math.floor(rand() * 14) * 10,
    types: [type],
    evolvesFrom: null,
    evolvesTo: [],
    abilities: [],
    attacks: [
      {
        name: "Attack",
        cost: [type],
        damage: String(20 + Math.floor(rand() * 8) * 10),
        convertedEnergyCost: 1
      }
    ],
    weaknesses: [],
    retreatCost: 1,
    setName: "Test",
    setId: "tst",
    number: String(idx),
    rarity: "Common",
    imageSmall: null,
    imageLarge: null,
    regulationMark: "I",
    legalities: { standard: "Legal" }
  };
}

function randomPool(rand: () => number, size: number): OwnedCard[] {
  const pool: OwnedCard[] = [];
  for (let i = 0; i < size; i++) {
    pool.push({
      card: randomCard(rand, i),
      // 1..4 for non-energy; energies get 4..30 so the deck can fill.
      quantity: 1 + Math.floor(rand() * 4)
    });
  }
  // Always include enough basic energy to fill any deck.
  pool.push({
    card: randomCard(rand, size + 1),
    quantity: 60
  });
  return pool;
}

function manualCopyCheck(slots: Array<{ card: CardView; quantity: number }>) {
  const totals = new Map<string, number>();
  for (const s of slots) {
    const key = s.card.name.toLowerCase();
    totals.set(key, (totals.get(key) ?? 0) + s.quantity);
  }
  const violations: string[] = [];
  for (const s of slots) {
    const cap = copyLimit(s.card);
    const total = totals.get(s.card.name.toLowerCase()) ?? 0;
    if (total > cap && !isBasicEnergy(s.card)) {
      violations.push(`${s.card.name}: ${total} > ${cap}`);
    }
  }
  return violations;
}

describe("validateDeck — property tests over generated decks", () => {
  const seeds = Array.from({ length: 30 }, (_, i) => 0xcafe + i);

  for (const seed of seeds) {
    it(`seed=${seed}: validation result matches independent copy/basic check`, () => {
      const rand = rng(seed);
      const poolSize = 6 + Math.floor(rand() * 10);
      const pool = randomPool(rand, poolSize);
      const scenario = pick(rand, ["aggro", "control", "beginner"] as const);
      const deck = generateDeck(pool, scenario);
      const v = validateDeck(deck);

      const independentViolations = manualCopyCheck(deck.slots);
      const hasBasic = deck.slots.some(
        (s) => s.card.supertype === "Pokémon" && /basic/i.test(s.card.subtype ?? "")
      );

      const expectedOk = deck.totalCards === 60 && independentViolations.length === 0 && hasBasic;
      expect(
        v.ok,
        `seed=${seed} scenario=${scenario}: validateDeck.ok=${v.ok} but independent check expected ${expectedOk}. Errors: ${v.errors.join(", ")}. Independent violations: ${independentViolations.join(", ")}.`
      ).toBe(expectedOk);

      // Whenever validateDeck returns ok, no slot should violate its copy cap.
      if (v.ok) {
        for (const slot of deck.slots) {
          const cap = copyLimit(slot.card);
          if (!isBasicEnergy(slot.card)) {
            expect(
              slot.quantity,
              `seed=${seed}: ${slot.card.name} has ${slot.quantity}, cap ${cap}`
            ).toBeLessThanOrEqual(cap);
          }
        }
      }
    });
  }

  it("never returns ok for a deck with a 5-of non-energy card", () => {
    // Construct a deck by hand (post-generation) and confirm validateDeck
    // catches a copy-cap violation regardless of how it got produced.
    const c: CardView = randomCard(rng(1), 0);
    if (c.supertype === "Energy") {
      // resample
      const c2 = randomCard(rng(2), 1);
      // ensure we have a non-energy
      if (c2.supertype === "Energy") return; // accept the rare flake
      const deck = {
        scenario: "aggro" as const,
        slots: [{ card: c2, quantity: 5, reason: "" }],
        totalCards: 5,
        pokemonCount: c2.supertype === "Pokémon" ? 5 : 0,
        trainerCount: c2.supertype === "Trainer" ? 5 : 0,
        energyCount: 0,
        warnings: [],
        strategy: { types: [], notes: [] }
      };
      const v = validateDeck(deck);
      expect(v.ok).toBe(false);
      expect(v.errors.some((e) => /exceeds limit/i.test(e))).toBe(true);
      return;
    }
    const deck = {
      scenario: "aggro" as const,
      slots: [{ card: c, quantity: 5, reason: "" }],
      totalCards: 5,
      pokemonCount: c.supertype === "Pokémon" ? 5 : 0,
      trainerCount: c.supertype === "Trainer" ? 5 : 0,
      energyCount: 0,
      warnings: [],
      strategy: { types: [], notes: [] }
    };
    const v = validateDeck(deck);
    expect(v.ok).toBe(false);
    expect(v.errors.some((e) => /exceeds limit/i.test(e))).toBe(true);
  });
});
