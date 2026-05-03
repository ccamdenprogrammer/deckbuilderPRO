// "Cards you don't own that would most improve this deck."
//
// Pure function — no DB access. The API route is responsible for fetching
// the candidate pool (Standard-legal cards from the DB) and passing it in.
// Keeping this DB-free makes it trivially testable.

import { isFormatLegal, type CardView } from "@/lib/cards";
import { scoreCard, type Scenario } from "@/lib/deck/scoring";
import type { GeneratedDeck, OwnedCard } from "@/lib/deck/generator";

const TARGET_RATIOS: Record<Scenario, { pokemon: number; trainer: number; energy: number }> = {
  aggro: { pokemon: 18, trainer: 28, energy: 14 },
  control: { pokemon: 14, trainer: 32, energy: 14 },
  beginner: { pokemon: 18, trainer: 27, energy: 15 }
};

export interface MissingCardSuggestion {
  cardId: string;
  name: string;
  supertype: string;
  subtype: string | null;
  imageSmall: string | null;
  score: number;
  reason: string;
}

export interface SuggestOptions {
  count?: number;
  format?: "standard" | "expanded" | "any";
}

export function suggestMissingCards(
  pool: OwnedCard[],
  candidatePool: CardView[],
  scenario: Scenario,
  deck: GeneratedDeck,
  options: SuggestOptions = {}
): MissingCardSuggestion[] {
  const count = options.count ?? 5;
  const format = options.format ?? "standard";

  const owned = new Set(pool.map((oc) => oc.card.name.toLowerCase()));
  const target = TARGET_RATIOS[scenario];
  const pokemonShortfall = Math.max(0, target.pokemon - deck.pokemonCount);
  const trainerShortfall = Math.max(0, target.trainer - deck.trainerCount);
  const energyShortfall = Math.max(0, target.energy - deck.energyCount);

  // Synergy boost: cards that share a type with the primary attacker.
  const themeTypes = new Set(deck.strategy.types ?? []);

  const candidates = candidatePool
    .filter((c) => isFormatLegal(c, format))
    .filter((c) => !owned.has(c.name.toLowerCase()));

  // Severity in [0,1]: 1.0 means the bucket has zero of its target. We boost
  // matching cards by `severity * 2.0` so a fully-starved bucket dominates the
  // ranking — suggesting a 4th Pokémon when the user has zero Trainers is
  // worse than suggesting any reasonable Trainer.
  const pokemonSeverity = target.pokemon > 0 ? Math.min(1, pokemonShortfall / target.pokemon) : 0;
  const trainerSeverity = target.trainer > 0 ? Math.min(1, trainerShortfall / target.trainer) : 0;
  const energySeverity = target.energy > 0 ? Math.min(1, energyShortfall / target.energy) : 0;
  const SEVERITY_WEIGHT = 2.0;

  const seenName = new Set<string>();
  const ranked = candidates
    .map((c) => {
      const synergyBoost = c.types.some((t) => themeTypes.has(t)) ? 0.6 : 0;
      let score = scoreCard(c, scenario, synergyBoost);

      if (c.supertype === "Pokémon") score += pokemonSeverity * SEVERITY_WEIGHT;
      else if (c.supertype === "Trainer") score += trainerSeverity * SEVERITY_WEIGHT;
      else if (c.supertype === "Energy") score += energySeverity * SEVERITY_WEIGHT;

      return { c, score };
    })
    .sort((a, b) => b.score - a.score);

  const out: MissingCardSuggestion[] = [];
  for (const r of ranked) {
    if (out.length >= count) break;
    const key = r.c.name.toLowerCase();
    if (seenName.has(key)) continue;
    seenName.add(key);
    out.push({
      cardId: r.c.id,
      name: r.c.name,
      supertype: r.c.supertype,
      subtype: r.c.subtype,
      imageSmall: r.c.imageSmall,
      score: Number(r.score.toFixed(3)),
      reason: reasonFor(r.c, deck, {
        pokemonShortfall,
        trainerShortfall,
        energyShortfall,
        themeTypes
      })
    });
  }
  return out;
}

interface ReasonContext {
  pokemonShortfall: number;
  trainerShortfall: number;
  energyShortfall: number;
  themeTypes: Set<string>;
}

function reasonFor(card: CardView, deck: GeneratedDeck, ctx: ReasonContext): string {
  if (card.supertype === "Pokémon") {
    if (card.types.some((t) => ctx.themeTypes.has(t))) {
      return `Strong ${card.types.join("/")} attacker — matches your ${deck.strategy.primaryAttacker ?? "current"} theme.`;
    }
    if (ctx.pokemonShortfall > 0) {
      return `Your Pokémon bucket is light by ${ctx.pokemonShortfall} — this is a top-scoring fit.`;
    }
    return `High-scoring Pokémon for ${deck.scenario} play.`;
  }
  if (card.supertype === "Trainer") {
    if (ctx.trainerShortfall > 0) {
      return `Your Trainer bucket is light by ${ctx.trainerShortfall} — this is the top-scoring missing piece.`;
    }
    const sub = (card.subtype ?? "").toLowerCase();
    if (sub.includes("supporter")) return "Top Supporter for draw/search consistency.";
    if (sub.includes("stadium")) return "Strong Stadium card for board control.";
    return "Top-scoring Trainer for this scenario.";
  }
  if (card.supertype === "Energy") {
    if (ctx.energyShortfall > 0) {
      return `Energy bucket is light by ${ctx.energyShortfall} — this would help.`;
    }
    return "Strong Energy fit for the deck.";
  }
  return "Top-scoring missing card.";
}
