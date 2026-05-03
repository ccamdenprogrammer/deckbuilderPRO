// Deck generation engine.
//
// Given a user's owned cards and a scenario, produce a legal 60-card deck
// using a template-then-greedy approach:
//   1. partition pool into Pokémon / Trainer / Energy
//   2. score each card against the scenario
//   3. seed the core attacker(s) and pull along their evolution chain + supporters
//   4. fill Pokémon → Trainers → Energies up to scenario-specific ratios
//   5. validate (60 cards, ≥1 Basic, copy caps) and patch deficits with
//      basic energies if available
//
// This is the rules-faithful skeleton the deep-research report describes:
// deterministic, explainable, and reproducible. ML/solver layers can wrap it later.

import {
  copyLimit,
  isBasicEnergy,
  isFormatLegal,
  type CardView,
  type Format
} from "@/lib/cards";
import { scoreCard, type Scenario, WEIGHTS } from "@/lib/deck/scoring";

export type { Scenario };

export interface OwnedCard {
  card: CardView;
  quantity: number;
}

export interface GenerateOptions {
  /** Format to filter the pool by. Defaults to "standard" (MVP scope). */
  format?: Format;
}

export interface DeckSlot {
  card: CardView;
  quantity: number;
  reason: string;
}

export interface GeneratedDeck {
  scenario: Scenario;
  slots: DeckSlot[];
  totalCards: number;
  pokemonCount: number;
  trainerCount: number;
  energyCount: number;
  warnings: string[];
  strategy: {
    primaryAttacker?: string;
    types: string[];
    notes: string[];
  };
}

interface Bucket {
  pokemon: OwnedCard[];
  trainer: OwnedCard[];
  energy: OwnedCard[];
}

const TARGET_RATIOS: Record<Scenario, { pokemon: number; trainer: number; energy: number }> = {
  // Roughly the baseline from the spec (15-20 / 25-30 / 10-15).
  aggro: { pokemon: 18, trainer: 28, energy: 14 },
  control: { pokemon: 14, trainer: 32, energy: 14 },
  beginner: { pokemon: 18, trainer: 27, energy: 15 }
};

function partition(pool: OwnedCard[]): Bucket {
  const b: Bucket = { pokemon: [], trainer: [], energy: [] };
  for (const oc of pool) {
    if (oc.card.supertype === "Pokémon") b.pokemon.push(oc);
    else if (oc.card.supertype === "Trainer") b.trainer.push(oc);
    else if (oc.card.supertype === "Energy") b.energy.push(oc);
  }
  return b;
}

function rankOwned(
  cards: OwnedCard[],
  scenario: Scenario,
  synergyByName: Map<string, number>
): Array<OwnedCard & { score: number }> {
  return cards
    .map((oc) => ({
      ...oc,
      score: scoreCard(oc.card, scenario, synergyByName.get(oc.card.name.toLowerCase()) ?? 0)
    }))
    .sort((a, b) => b.score - a.score);
}

/** Track per-card-name copies we've already added (4-copy rule by name). */
class CopyTracker {
  private byName = new Map<string, number>();

  add(card: CardView, qty: number) {
    const key = card.name.toLowerCase();
    this.byName.set(key, (this.byName.get(key) ?? 0) + qty);
  }

  used(card: CardView): number {
    return this.byName.get(card.name.toLowerCase()) ?? 0;
  }

  available(card: CardView, ownedQty: number): number {
    const cap = copyLimit(card);
    return Math.max(0, Math.min(cap, ownedQty) - this.used(card));
  }
}

interface BuildContext {
  scenario: Scenario;
  tracker: CopyTracker;
  slots: Map<string, DeckSlot>; // by card.id
}

function addSlot(ctx: BuildContext, card: CardView, qty: number, reason: string) {
  if (qty <= 0) return;
  ctx.tracker.add(card, qty);
  const existing = ctx.slots.get(card.id);
  if (existing) {
    existing.quantity += qty;
    existing.reason = reason || existing.reason;
  } else {
    ctx.slots.set(card.id, { card, quantity: qty, reason });
  }
}

function totalQuantity(slots: Map<string, DeckSlot>): number {
  let n = 0;
  for (const s of slots.values()) n += s.quantity;
  return n;
}

function deficitTo(slots: Map<string, DeckSlot>, target: number): number {
  return Math.max(0, target - totalQuantity(slots));
}

function pickEvolutionLine(
  attacker: CardView,
  pokemonPool: OwnedCard[]
): OwnedCard[] {
  // Walk evolvesFrom backwards to find pre-evos in the user's pool.
  const line: OwnedCard[] = [];
  let current: CardView | null = attacker;
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    if (!current.evolvesFrom) break;
    const preName: string = current.evolvesFrom.toLowerCase();
    const owned: OwnedCard | undefined = pokemonPool.find(
      (p) => p.card.name.toLowerCase() === preName
    );
    if (!owned) break;
    line.unshift(owned);
    current = owned.card;
  }
  return line;
}

/**
 * True when every pre-evolution stage required by `card` is present in the
 * user's pool. Stops at a Basic (no `evolvesFrom`). A Stage-2 with a missing
 * Stage-1 fails this check, which is what we want — promoting it to primary
 * attacker would leave the deck unable to evolve into it.
 */
function hasFullEvolutionChain(card: CardView, pokemonPool: OwnedCard[]): boolean {
  let current: CardView | null = card;
  const seen = new Set<string>();
  while (current && current.evolvesFrom) {
    if (seen.has(current.id)) return false;
    seen.add(current.id);
    const preName: string = current.evolvesFrom.toLowerCase();
    const owned = pokemonPool.find((p) => p.card.name.toLowerCase() === preName);
    if (!owned) return false;
    current = owned.card;
  }
  return true;
}

function attackerEnergyTypes(attacker: CardView): string[] {
  const types = new Set<string>();
  for (const atk of attacker.attacks) {
    for (const c of atk.cost ?? []) {
      if (c && c !== "Colorless") types.add(c);
    }
  }
  return Array.from(types);
}

function sumPokemon(slots: Map<string, DeckSlot>): number {
  let n = 0;
  for (const s of slots.values()) if (s.card.supertype === "Pokémon") n += s.quantity;
  return n;
}
function sumTrainer(slots: Map<string, DeckSlot>): number {
  let n = 0;
  for (const s of slots.values()) if (s.card.supertype === "Trainer") n += s.quantity;
  return n;
}
function sumEnergy(slots: Map<string, DeckSlot>): number {
  let n = 0;
  for (const s of slots.values()) if (s.card.supertype === "Energy") n += s.quantity;
  return n;
}
function hasBasicPokemon(slots: Map<string, DeckSlot>): boolean {
  for (const s of slots.values()) {
    if (s.card.supertype === "Pokémon" && /basic/i.test(s.card.subtype ?? "")) return true;
  }
  return false;
}

function fillUpTo(
  ctx: BuildContext,
  ranked: Array<OwnedCard & { score: number }>,
  reasonByPick: (oc: OwnedCard) => string,
  slotsCount: () => number,
  target: number
) {
  for (const oc of ranked) {
    if (slotsCount() >= target) break;
    const remaining = target - slotsCount();
    const take = Math.min(remaining, ctx.tracker.available(oc.card, oc.quantity));
    if (take > 0) addSlot(ctx, oc.card, take, reasonByPick(oc));
  }
}

export function generateDeck(
  pool: OwnedCard[],
  scenario: Scenario,
  options: GenerateOptions = {}
): GeneratedDeck {
  const warnings: string[] = [];
  const targets = TARGET_RATIOS[scenario];
  const format: Format = options.format ?? "standard";

  // Filter the pool down to format-legal cards before anything else. This is
  // the deterministic legality gate the deep-research report calls out: if a
  // card isn't Standard-legal, it can't appear in a Standard deck regardless
  // of how high it scores. Phase 2 will swap this for a snapshot-aware check.
  const filteredPool = pool.filter((oc) => isFormatLegal(oc.card, format));
  const filteredOut = pool.length - filteredPool.length;
  if (format !== "any" && filteredOut > 0) {
    warnings.push(
      `${filteredOut} owned card${filteredOut === 1 ? "" : "s"} excluded as not ${format}-legal.`
    );
  }
  const buckets = partition(filteredPool);

  const ctx: BuildContext = {
    scenario,
    tracker: new CopyTracker(),
    slots: new Map()
  };

  // Phase 1: pick the primary attacker among Pokémon. Skip attackers whose
  // evolution chain isn't fully owned — promoting a Stage-2 with a missing
  // Stage-1 leaves the deck unable to actually field the attacker.
  let synergy = new Map<string, number>();
  const initialPokeRanked = rankOwned(buckets.pokemon, scenario, synergy);
  const primaryAttacker =
    initialPokeRanked.find(
      (p) => p.card.attacks.length > 0 && hasFullEvolutionChain(p.card, buckets.pokemon)
    )?.card ?? null;

  const strategyTypes: string[] = [];
  if (primaryAttacker) {
    strategyTypes.push(...primaryAttacker.types);
    // Boost cards sharing types with the primary attacker.
    for (const oc of pool) {
      const shared = oc.card.types.some((t) => primaryAttacker.types.includes(t));
      if (shared) synergy.set(oc.card.name.toLowerCase(), 0.8);
    }

    // Seed the core: up to 4 of the primary attacker.
    const primaryQty = initialPokeRanked.find((p) => p.card.id === primaryAttacker.id)?.quantity ?? 0;
    addSlot(
      ctx,
      primaryAttacker,
      Math.min(4, primaryQty),
      "Primary attacker — chosen for best damage-per-energy ratio in your collection."
    );

    // Pull along evolution chain.
    const line = pickEvolutionLine(primaryAttacker, buckets.pokemon);
    for (const pre of line) {
      const take = Math.min(4, ctx.tracker.available(pre.card, pre.quantity));
      if (take > 0) {
        addSlot(ctx, pre.card, take, `Evolution stage for ${primaryAttacker.name}.`);
      }
    }
  } else {
    warnings.push(
      "No Pokémon with attacks found in your collection — generated deck will be incomplete."
    );
  }

  // Phase 2: fill remaining Pokémon slots with high-scoring options.
  const pokeRanked = rankOwned(buckets.pokemon, scenario, synergy);
  fillUpTo(
    ctx,
    pokeRanked,
    (oc) =>
      oc.card.id === primaryAttacker?.id
        ? "Primary attacker."
        : "Support Pokémon — adds redundancy or alternate attacker.",
    () => sumPokemon(ctx.slots),
    targets.pokemon
  );

  // Phase 3: Trainers — heavy emphasis on consistency/disruption per scenario.
  const trainerRanked = rankOwned(buckets.trainer, scenario, synergy);
  fillUpTo(
    ctx,
    trainerRanked,
    (oc) => {
      const sub = (oc.card.subtype ?? "").toLowerCase();
      if (sub.includes("supporter")) return "Supporter — draw/search engine.";
      if (sub.includes("stadium")) return "Stadium — board-state advantage.";
      if (sub.includes("tool")) return "Pokémon Tool — situational boost.";
      return "Item — low-cost utility.";
    },
    () => sumTrainer(ctx.slots),
    targets.trainer
  );

  // Phase 4: Energy — match required types from the primary attacker.
  const wantedTypes = primaryAttacker ? attackerEnergyTypes(primaryAttacker) : [];
  const energyRanked = buckets.energy.slice().sort((a, b) => {
    const aMatch = wantedTypes.some((t) =>
      a.card.name.toLowerCase().includes(t.toLowerCase())
    )
      ? 1
      : 0;
    const bMatch = wantedTypes.some((t) =>
      b.card.name.toLowerCase().includes(t.toLowerCase())
    )
      ? 1
      : 0;
    if (aMatch !== bMatch) return bMatch - aMatch;
    // Prefer basic energy after type match.
    return (
      (isBasicEnergy(b.card) ? 1 : 0) - (isBasicEnergy(a.card) ? 1 : 0)
    );
  });

  for (const oc of energyRanked) {
    if (sumEnergy(ctx.slots) >= targets.energy) break;
    const remaining = targets.energy - sumEnergy(ctx.slots);
    const take = Math.min(remaining, ctx.tracker.available(oc.card, oc.quantity));
    if (take > 0) {
      const matches = wantedTypes.some((t) =>
        oc.card.name.toLowerCase().includes(t.toLowerCase())
      );
      addSlot(
        ctx,
        oc.card,
        take,
        matches ? "Energy — matches your attacker's cost." : "Energy — fills curve."
      );
    }
  }

  // Phase 5: pad to 60. Prefer additional basic energies if shortfall, else
  // any remaining trainer/pokémon copies.
  let total = totalQuantity(ctx.slots);
  if (total < 60) {
    const basicEnergies = energyRanked.filter((e) => isBasicEnergy(e.card));
    for (const oc of basicEnergies) {
      if (total >= 60) break;
      // Basic energy: not bound by 4-copy rule but still bound by ownership.
      const room = Math.min(60 - total, oc.quantity - ctx.tracker.used(oc.card));
      if (room > 0) {
        addSlot(ctx, oc.card, room, "Basic energy padding.");
        total += room;
      }
    }
  }

  // Last resort: pad with any remaining trainer/poke copies.
  if (total < 60) {
    const all = [...trainerRanked, ...pokeRanked, ...energyRanked];
    for (const oc of all) {
      if (total >= 60) break;
      const take = Math.min(60 - total, ctx.tracker.available(oc.card, oc.quantity));
      if (take > 0) {
        addSlot(ctx, oc.card, take, "Filler — best remaining option.");
        total += take;
      }
    }
  }

  // Validation.
  total = totalQuantity(ctx.slots);
  if (total < 60) {
    const shortfall = 60 - total;
    const shortBuckets: string[] = [];
    if (sumPokemon(ctx.slots) < targets.pokemon) {
      shortBuckets.push(
        `Pokémon (${sumPokemon(ctx.slots)}/${targets.pokemon} target)`
      );
    }
    if (sumTrainer(ctx.slots) < targets.trainer) {
      shortBuckets.push(
        `Trainer (${sumTrainer(ctx.slots)}/${targets.trainer} target)`
      );
    }
    if (sumEnergy(ctx.slots) < targets.energy) {
      shortBuckets.push(
        `Energy (${sumEnergy(ctx.slots)}/${targets.energy} target)`
      );
    }
    const detail =
      shortBuckets.length > 0
        ? `Underfilled buckets: ${shortBuckets.join(", ")}.`
        : "All buckets filled but copy caps prevented further additions.";
    warnings.push(
      `Deck is ${total}/60 cards — short by ${shortfall}. ${detail} Add more cards to your collection.`
    );
  }
  if (!hasBasicPokemon(ctx.slots)) {
    warnings.push("No Basic Pokémon in deck — illegal as written. Add at least one Basic.");
  }

  // Build strategy notes.
  const notes: string[] = [];
  const w = WEIGHTS[scenario];
  if (scenario === "aggro") {
    notes.push("Race plan: dump damage early with cheap attacks before opponents stabilize.");
  } else if (scenario === "control") {
    notes.push(
      "Disruption plan: deny resources, recycle removals, and outlast opponents into late game."
    );
  } else {
    notes.push(
      "Beginner plan: simple Stage-1 evolution line with redundant draw support and matching energy."
    );
  }
  if (w.preferLowEnergyCost) notes.push("Prefer attacks with 1–2 energy cost.");

  const slots = Array.from(ctx.slots.values()).sort((a, b) => {
    const order = { Pokémon: 0, Trainer: 1, Energy: 2 } as Record<string, number>;
    const sa = order[a.card.supertype] ?? 9;
    const sb = order[b.card.supertype] ?? 9;
    if (sa !== sb) return sa - sb;
    return a.card.name.localeCompare(b.card.name);
  });

  return {
    scenario,
    slots,
    totalCards: totalQuantity(ctx.slots),
    pokemonCount: sumPokemon(ctx.slots),
    trainerCount: sumTrainer(ctx.slots),
    energyCount: sumEnergy(ctx.slots),
    warnings,
    strategy: {
      primaryAttacker: primaryAttacker?.name,
      types: strategyTypes,
      notes
    }
  };
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export interface SlotLike {
  card: CardView;
  quantity: number;
}

/**
 * Run the deterministic legality checks against a flat list of slots. Used by
 * both `validateDeck` (post-generation) and the saved-deck detail page (which
 * has slots from the DB, not a `GeneratedDeck`).
 */
export function validateSlots(slots: SlotLike[], options: { format?: Format } = {}): ValidationResult {
  const errors: string[] = [];
  const total = slots.reduce((n, s) => n + s.quantity, 0);
  if (total !== 60) errors.push(`Deck has ${total} cards; must be 60.`);

  const byName = new Map<string, number>();
  for (const slot of slots) {
    const key = slot.card.name.toLowerCase();
    byName.set(key, (byName.get(key) ?? 0) + slot.quantity);
  }
  for (const slot of slots) {
    const cap = copyLimit(slot.card);
    const totalForName = byName.get(slot.card.name.toLowerCase()) ?? 0;
    if (totalForName > cap && !isBasicEnergy(slot.card)) {
      errors.push(`${slot.card.name}: ${totalForName} copies exceeds limit of ${cap}.`);
    }
  }

  const hasBasic = slots.some(
    (s) => s.card.supertype === "Pokémon" && /basic/i.test(s.card.subtype ?? "")
  );
  if (!hasBasic) errors.push("Deck must contain at least one Basic Pokémon.");

  if (options.format && options.format !== "any") {
    for (const slot of slots) {
      if (!isFormatLegal(slot.card, options.format)) {
        errors.push(`${slot.card.name} is not ${options.format}-legal.`);
      }
    }
  }

  // Dedupe to keep the UI tidy.
  return { ok: errors.length === 0, errors: Array.from(new Set(errors)) };
}

export function validateDeck(deck: GeneratedDeck): ValidationResult {
  return validateSlots(deck.slots);
}
