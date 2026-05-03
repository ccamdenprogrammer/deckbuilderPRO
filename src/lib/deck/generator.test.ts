import { describe, expect, it } from "vitest";
import type { CardView } from "@/lib/cards";
import { generateDeck, validateDeck, type OwnedCard } from "@/lib/deck/generator";

// --- helpers ---------------------------------------------------------------

function card(partial: Partial<CardView> & { id: string; name: string; supertype: string }): CardView {
  return {
    subtype: null,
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
    number: "1",
    rarity: "Common",
    imageSmall: null,
    imageLarge: null,
    regulationMark: "I",
    legalities: { standard: "Legal" },
    ...partial
  };
}

function pokemon(partial: Partial<CardView> & { id: string; name: string }): CardView {
  return card({
    supertype: "Pokémon",
    subtype: "Basic",
    hp: 90,
    types: ["Electric"],
    attacks: [{ name: "Zap", cost: ["Electric"], damage: "30", convertedEnergyCost: 1 }],
    ...partial
  });
}

function trainer(partial: Partial<CardView> & { id: string; name: string }): CardView {
  return card({ supertype: "Trainer", subtype: "Item", ...partial });
}

function basicEnergy(name: string): CardView {
  return card({
    id: `energy-${name}`,
    name: `${name} Energy`,
    supertype: "Energy",
    subtype: "Basic",
    legalities: { standard: "Legal" }
  });
}

function ownedFrom(...entries: Array<[CardView, number]>): OwnedCard[] {
  return entries.map(([c, q]) => ({ card: c, quantity: q }));
}

/**
 * Build a wide pool that's guaranteed to have enough material to fill 60
 * cards under the default ratios (18 Pokémon / 28 Trainers / 14 Energy).
 */
function richPool(): OwnedCard[] {
  const pkmn: OwnedCard[] = [];
  for (let i = 0; i < 6; i++) {
    pkmn.push({
      card: pokemon({ id: `pk-${i}`, name: `Pikamon ${i}` }),
      quantity: 4
    });
  }
  const trainers: OwnedCard[] = [];
  for (let i = 0; i < 10; i++) {
    trainers.push({
      card: trainer({
        id: `tr-${i}`,
        name: `Helper ${i}`,
        subtype: i % 2 === 0 ? "Supporter" : "Item"
      }),
      quantity: 4
    });
  }
  const energies: OwnedCard[] = [{ card: basicEnergy("Lightning"), quantity: 30 }];
  return [...pkmn, ...trainers, ...energies];
}

// --- tests -----------------------------------------------------------------

describe("generateDeck", () => {
  it("fills a deck to exactly 60 cards from a rich pool", () => {
    const deck = generateDeck(richPool(), "aggro");
    expect(deck.totalCards).toBe(60);
    expect(deck.pokemonCount + deck.trainerCount + deck.energyCount).toBe(60);
  });

  it("respects the 4-copy cap on non-basic-energy cards", () => {
    const deck = generateDeck(richPool(), "aggro");
    for (const slot of deck.slots) {
      if (slot.card.supertype === "Energy" && /basic/i.test(slot.card.subtype ?? "")) continue;
      expect(slot.quantity, `${slot.card.name} should be ≤4`).toBeLessThanOrEqual(4);
    }
  });

  it("respects the 1-copy cap on ACE SPEC cards", () => {
    const aceSpec = trainer({
      id: "ace-1",
      name: "Master Ball",
      subtype: "Item, ACE SPEC"
    });
    const pool = [...richPool(), { card: aceSpec, quantity: 4 }];
    const deck = generateDeck(pool, "aggro");
    const slot = deck.slots.find((s) => s.card.id === "ace-1");
    if (slot) {
      expect(slot.quantity).toBe(1);
    }
  });

  it("respects the 1-copy cap on Radiant Pokémon", () => {
    const radiant = pokemon({
      id: "rad-1",
      name: "Radiant Charizard",
      subtype: "Basic, Radiant"
    });
    const pool = [...richPool(), { card: radiant, quantity: 4 }];
    const deck = generateDeck(pool, "aggro");
    const slot = deck.slots.find((s) => s.card.id === "rad-1");
    if (slot) {
      expect(slot.quantity).toBe(1);
    }
  });

  it("allows more than 4 of a Basic Energy", () => {
    const deck = generateDeck(richPool(), "beginner");
    const energySlot = deck.slots.find((s) => s.card.supertype === "Energy");
    expect(energySlot).toBeDefined();
    if (energySlot) {
      // The generator should be able to put well more than 4 basic energies in.
      expect(energySlot.quantity).toBeGreaterThan(4);
    }
  });

  it("warns when no Pokémon with attacks are owned", () => {
    const pool = ownedFrom([trainer({ id: "t1", name: "Helper" }), 4], [basicEnergy("Lightning"), 60]);
    const deck = generateDeck(pool, "aggro");
    expect(deck.warnings.some((w) => /no pokémon with attacks/i.test(w))).toBe(true);
  });

  it("undersized warning identifies which bucket starved", () => {
    // Tiny pool: 1 Pokémon, 1 Trainer, 5 basic energies. Cannot fill 60.
    const pool = ownedFrom(
      [pokemon({ id: "p1", name: "Lone Mon" }), 1],
      [trainer({ id: "t1", name: "Helper" }), 1],
      [basicEnergy("Lightning"), 5]
    );
    const deck = generateDeck(pool, "aggro");
    const undersized = deck.warnings.find((w) => /short by/i.test(w));
    expect(undersized).toBeDefined();
    // All three buckets are under target, so all three should be named.
    expect(undersized).toMatch(/Pokémon/);
    expect(undersized).toMatch(/Trainer/);
    expect(undersized).toMatch(/Energy/);
  });

  it("filters out non-Standard-legal cards by default", () => {
    const rotated = pokemon({
      id: "rot-1",
      name: "Old Pikachu",
      legalities: { standard: "Banned" }
    });
    const pool = [...richPool(), { card: rotated, quantity: 4 }];
    const deck = generateDeck(pool, "aggro");
    expect(deck.slots.find((s) => s.card.id === "rot-1")).toBeUndefined();
    expect(deck.warnings.some((w) => /excluded as not standard-legal/i.test(w))).toBe(true);
  });

  it("with format: any does not filter rotated cards", () => {
    const rotated = pokemon({
      id: "rot-2",
      name: "Old Charizard",
      legalities: { standard: "Banned" }
    });
    const pool = ownedFrom([rotated, 4], [basicEnergy("Fire"), 60]);
    const deck = generateDeck(pool, "aggro", { format: "any" });
    expect(deck.slots.some((s) => s.card.id === "rot-2")).toBe(true);
  });

  it("does not promote a Stage-2 attacker whose Stage-1 is missing", () => {
    const stage2 = pokemon({
      id: "ch-2",
      name: "Charizard",
      subtype: "Stage 2",
      evolvesFrom: "Charmeleon",
      hp: 180,
      attacks: [{ name: "Inferno", cost: ["Fire", "Fire"], damage: "200", convertedEnergyCost: 2 }]
    });
    const basicAttacker = pokemon({
      id: "pk-fallback",
      name: "Fallback Mon"
    });
    const pool = ownedFrom(
      [stage2, 4],
      [basicAttacker, 4],
      [basicEnergy("Lightning"), 30]
    );
    const deck = generateDeck(pool, "aggro");
    expect(deck.strategy.primaryAttacker).toBe("Fallback Mon");
  });

  it("includes the Stage-1 in the deck when both stages are owned", () => {
    const stage1 = pokemon({
      id: "rs-1",
      name: "Charmeleon",
      subtype: "Stage 1",
      evolvesFrom: "Charmander"
    });
    const basic = pokemon({
      id: "rs-0",
      name: "Charmander",
      subtype: "Basic"
    });
    const stage2 = pokemon({
      id: "rs-2",
      name: "Charizard ex",
      subtype: "Stage 2",
      evolvesFrom: "Charmeleon",
      hp: 200,
      types: ["Fire"],
      attacks: [{ name: "Inferno", cost: ["Fire", "Fire"], damage: "200", convertedEnergyCost: 2 }]
    });
    const pool = [
      ...richPool().filter((oc) => oc.card.supertype !== "Pokémon"),
      { card: stage2, quantity: 2 },
      { card: stage1, quantity: 3 },
      { card: basic, quantity: 4 }
    ];
    const deck = generateDeck(pool, "aggro");
    const ids = new Set(deck.slots.map((s) => s.card.id));
    expect(ids.has("rs-2")).toBe(true);
    expect(ids.has("rs-1")).toBe(true);
    expect(ids.has("rs-0")).toBe(true);
  });

  it("returns deterministic output for the same input", () => {
    const a = generateDeck(richPool(), "control");
    const b = generateDeck(richPool(), "control");
    expect(a.totalCards).toBe(b.totalCards);
    expect(a.slots.map((s) => `${s.card.id}:${s.quantity}`)).toEqual(
      b.slots.map((s) => `${s.card.id}:${s.quantity}`)
    );
  });
});

describe("validateDeck", () => {
  it("flags a deck that isn't 60 cards", () => {
    const undersizedPool: OwnedCard[] = [
      { card: pokemon({ id: "p", name: "Lone Pikachu" }), quantity: 1 },
      { card: basicEnergy("Lightning"), quantity: 5 }
    ];
    const deck = generateDeck(undersizedPool, "aggro");
    const v = validateDeck(deck);
    expect(v.ok).toBe(false);
    expect(v.errors.some((e) => /60/.test(e))).toBe(true);
  });

  it("flags a deck with no Basic Pokémon", () => {
    const noBasicPool = ownedFrom(
      [pokemon({ id: "s1", name: "Stage One Only", subtype: "Stage 1" }), 4],
      [trainer({ id: "tr", name: "Helper" }), 30],
      [basicEnergy("Lightning"), 30]
    );
    const deck = generateDeck(noBasicPool, "aggro");
    const v = validateDeck(deck);
    expect(v.ok).toBe(false);
    expect(v.errors.some((e) => /basic pokémon/i.test(e))).toBe(true);
  });

  it("passes a clean rich-pool deck (60, has Basic, copy caps respected)", () => {
    const deck = generateDeck(richPool(), "aggro");
    const v = validateDeck(deck);
    expect(v.ok).toBe(true);
    expect(v.errors).toEqual([]);
  });
});
