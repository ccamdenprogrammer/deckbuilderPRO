import { describe, expect, it } from "vitest";
import type { CardView } from "@/lib/cards";
import { generateDeck, type OwnedCard } from "@/lib/deck/generator";
import { suggestMissingCards } from "@/lib/deck/suggestions";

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
    subtype: "Basic"
  });
}

describe("suggestMissingCards", () => {
  it("never suggests a card the user already owns", () => {
    const owned = pokemon({ id: "p1", name: "Owned Pikachu" });
    const candidate = pokemon({ id: "p2", name: "Owned Pikachu" }); // same name, different id
    const pool: OwnedCard[] = [
      { card: owned, quantity: 4 },
      { card: trainer({ id: "t1", name: "Helper", subtype: "Supporter" }), quantity: 4 },
      { card: basicEnergy("Lightning"), quantity: 30 }
    ];
    const deck = generateDeck(pool, "aggro");
    const suggestions = suggestMissingCards(
      pool,
      [
        candidate,
        pokemon({ id: "p3", name: "New Mon" }),
        trainer({ id: "t2", name: "New Helper", subtype: "Supporter" })
      ],
      "aggro",
      deck
    );
    expect(suggestions.find((s) => s.name === "Owned Pikachu")).toBeUndefined();
  });

  it("respects the count limit", () => {
    const pool: OwnedCard[] = [{ card: basicEnergy("Lightning"), quantity: 60 }];
    const deck = generateDeck(pool, "aggro");
    const candidates: CardView[] = [];
    for (let i = 0; i < 20; i++) {
      candidates.push(trainer({ id: `t-${i}`, name: `Helper ${i}`, subtype: "Supporter" }));
    }
    const suggestions = suggestMissingCards(pool, candidates, "aggro", deck, { count: 3 });
    expect(suggestions.length).toBe(3);
  });

  it("prefers cards that fit the underfilled bucket", () => {
    // Pool has only Pokémon and basic energy. Trainer bucket will be empty.
    const pool: OwnedCard[] = [
      { card: pokemon({ id: "p1", name: "Owned Mon" }), quantity: 4 },
      { card: basicEnergy("Lightning"), quantity: 60 }
    ];
    const deck = generateDeck(pool, "aggro");
    const candidates: CardView[] = [
      pokemon({ id: "px", name: "Some Mon" }),
      trainer({ id: "tx", name: "Top Supporter", subtype: "Supporter" }),
      pokemon({ id: "py", name: "Other Mon" })
    ];
    const suggestions = suggestMissingCards(pool, candidates, "aggro", deck, { count: 1 });
    expect(suggestions.length).toBe(1);
    // Trainer should win because Trainer bucket is starved.
    expect(suggestions[0].supertype).toBe("Trainer");
  });

  it("filters out non-Standard-legal candidates", () => {
    const pool: OwnedCard[] = [{ card: basicEnergy("Lightning"), quantity: 60 }];
    const deck = generateDeck(pool, "aggro");
    const banned = trainer({
      id: "ban",
      name: "Old Trainer",
      subtype: "Supporter",
      legalities: { standard: "Banned" }
    });
    const ok = trainer({ id: "ok", name: "New Trainer", subtype: "Supporter" });
    const suggestions = suggestMissingCards(pool, [banned, ok], "aggro", deck);
    expect(suggestions.find((s) => s.cardId === "ban")).toBeUndefined();
    expect(suggestions.find((s) => s.cardId === "ok")).toBeDefined();
  });
});
