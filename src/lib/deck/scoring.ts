// Per-card scoring used by the generator. Score is in [0,1]-ish range.
// Each scenario weights subscores differently.

import type { CardView } from "@/lib/cards";

export type Scenario = "aggro" | "control" | "beginner";

export interface SubScores {
  attackEfficiency: number; // damage per energy cost
  consistency: number;      // search/draw value
  evolutionViability: number; // simple stage-1 chains rank highest for beginner
  synergy: number;          // type/strategy alignment with seed
  rarityWeight: number;
}

const ZERO: SubScores = {
  attackEfficiency: 0,
  consistency: 0,
  evolutionViability: 0,
  synergy: 0,
  rarityWeight: 0
};

const DRAW_KEYWORDS = [
  "draw",
  "search your deck",
  "look at the top",
  "shuffle your deck",
  "put a card",
  "your hand"
];

const DISRUPTION_KEYWORDS = [
  "discard",
  "switch",
  "knocks out",
  "doesn't work",
  "cant attack",
  "can't attack",
  "asleep",
  "paralyzed",
  "confused",
  "poisoned"
];

const HEAL_KEYWORDS = ["heal", "remove", "damage counter"];

function trainerText(card: CardView): string {
  const ability = card.abilities.map((a) => a.text ?? "").join(" ");
  const attack = card.attacks.map((a) => a.text ?? "").join(" ");
  return `${ability} ${attack}`.toLowerCase();
}

function attackEfficiency(card: CardView): number {
  if (card.supertype !== "Pokémon" || card.attacks.length === 0) return 0;
  let best = 0;
  for (const atk of card.attacks) {
    const cost = atk.convertedEnergyCost ?? atk.cost?.length ?? 0;
    const dmgRaw = (atk.damage ?? "0").replace(/[^\d]/g, "");
    const dmg = parseInt(dmgRaw, 10) || 0;
    if (dmg <= 0) continue;
    // damage per energy, normalized so 60dmg/2energy = 30 → 0.6.
    const ratio = dmg / Math.max(1, cost);
    const norm = Math.min(1, ratio / 50);
    if (norm > best) best = norm;
  }
  return best;
}

function consistency(card: CardView): number {
  if (card.supertype !== "Trainer") {
    // Pokémon abilities can also enable consistency.
    if (card.abilities.length === 0) return 0;
    const text = card.abilities.map((a) => a.text ?? "").join(" ").toLowerCase();
    return DRAW_KEYWORDS.some((k) => text.includes(k)) ? 0.6 : 0.2;
  }
  const text = trainerText(card);
  let score = 0;
  if (DRAW_KEYWORDS.some((k) => text.includes(k))) score += 0.6;
  // Boss/Supporter-style swing cards are critical too.
  const sub = (card.subtype ?? "").toLowerCase();
  if (sub.includes("supporter")) score += 0.2;
  if (sub.includes("item")) score += 0.1;
  return Math.min(1, score);
}

function evolutionViability(card: CardView): number {
  if (card.supertype !== "Pokémon") return 0;
  const sub = (card.subtype ?? "").toLowerCase();
  if (sub.includes("basic")) return 0.5;
  if (sub.includes("stage 1")) return 0.7;
  if (sub.includes("stage 2")) return 0.4; // harder to set up
  if (sub.includes("vstar") || sub.includes("vmax") || sub.includes("ex")) return 0.85;
  return 0.4;
}

function rarityWeight(card: CardView): number {
  const r = (card.rarity ?? "").toLowerCase();
  if (r.includes("rare ultra") || r.includes("rare secret") || r.includes("rare holo")) return 1.0;
  if (r.includes("rare")) return 0.7;
  if (r.includes("uncommon")) return 0.4;
  if (r.includes("common")) return 0.25;
  return 0.3;
}

function disruptionScore(card: CardView): number {
  if (card.supertype === "Energy") return 0;
  const text =
    card.supertype === "Trainer"
      ? trainerText(card)
      : card.attacks.map((a) => a.text ?? "").join(" ").toLowerCase();
  return DISRUPTION_KEYWORDS.some((k) => text.includes(k)) ? 1 : 0;
}

function healScore(card: CardView): number {
  if (card.supertype === "Energy") return 0;
  const text =
    card.supertype === "Trainer"
      ? trainerText(card)
      : card.abilities.map((a) => a.text ?? "").join(" ").toLowerCase();
  return HEAL_KEYWORDS.some((k) => text.includes(k)) ? 1 : 0;
}

export function subScores(card: CardView): SubScores {
  if (card.supertype === "Energy") return ZERO;
  return {
    attackEfficiency: attackEfficiency(card),
    consistency: consistency(card),
    evolutionViability: evolutionViability(card),
    synergy: 0, // filled in later by the generator (depends on seeded core)
    rarityWeight: rarityWeight(card)
  };
}

export interface ScenarioWeights {
  attackEfficiency: number;
  consistency: number;
  evolutionViability: number;
  synergy: number;
  rarityWeight: number;
  disruption: number;
  heal: number;
  // Additional shaping
  preferLowEnergyCost: boolean;
  preferStage1OrLess: boolean;
}

export const WEIGHTS: Record<Scenario, ScenarioWeights> = {
  aggro: {
    attackEfficiency: 0.45,
    consistency: 0.2,
    evolutionViability: 0.1,
    synergy: 0.15,
    rarityWeight: 0.05,
    disruption: 0.0,
    heal: 0.0,
    preferLowEnergyCost: true,
    preferStage1OrLess: true
  },
  control: {
    attackEfficiency: 0.15,
    consistency: 0.25,
    evolutionViability: 0.1,
    synergy: 0.15,
    rarityWeight: 0.05,
    disruption: 0.2,
    heal: 0.1,
    preferLowEnergyCost: false,
    preferStage1OrLess: false
  },
  beginner: {
    attackEfficiency: 0.25,
    consistency: 0.25,
    evolutionViability: 0.25,
    synergy: 0.15,
    rarityWeight: 0.05,
    disruption: 0.0,
    heal: 0.05,
    preferLowEnergyCost: true,
    preferStage1OrLess: true
  }
};

export function scoreCard(card: CardView, scenario: Scenario, synergyBoost = 0): number {
  const w = WEIGHTS[scenario];
  const s = subScores(card);
  const synergy = Math.min(1, synergyBoost);

  let score =
    s.attackEfficiency * w.attackEfficiency +
    s.consistency * w.consistency +
    s.evolutionViability * w.evolutionViability +
    synergy * w.synergy +
    s.rarityWeight * w.rarityWeight +
    disruptionScore(card) * w.disruption +
    healScore(card) * w.heal;

  // Penalties.
  if (w.preferStage1OrLess && /stage 2/i.test(card.subtype ?? "")) {
    score -= 0.1;
  }
  if (w.preferLowEnergyCost && card.supertype === "Pokémon") {
    const minCost = card.attacks.reduce(
      (acc, a) => Math.min(acc, a.convertedEnergyCost ?? a.cost?.length ?? 99),
      99
    );
    if (minCost >= 3) score -= 0.05;
  }

  return Math.max(0, score);
}
