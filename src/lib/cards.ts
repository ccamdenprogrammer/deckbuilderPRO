// Card-domain types and JSON helpers.
// Prisma stores complex fields as JSON strings (SQLite limitation), so we
// expose typed `decode`/`encode` helpers and a `CardView` shape for UI/engine.

import type { Card as PrismaCard } from "@prisma/client";

export type CardSupertype = "Pokémon" | "Trainer" | "Energy";

export interface Attack {
  name: string;
  cost: string[]; // ["Fire", "Colorless"]
  damage?: string;
  text?: string;
  convertedEnergyCost?: number;
}

export interface Ability {
  name: string;
  text?: string;
  type?: string;
}

export interface Weakness {
  type: string;
  value: string;
}

export interface Legalities {
  standard?: string;
  expanded?: string;
  unlimited?: string;
}

export interface CardView {
  id: string;
  name: string;
  supertype: string;
  subtype: string | null;
  hp: number | null;
  types: string[];
  evolvesFrom: string | null;
  evolvesTo: string[];
  abilities: Ability[];
  attacks: Attack[];
  weaknesses: Weakness[];
  retreatCost: number | null;
  setName: string | null;
  setId: string | null;
  number: string | null;
  rarity: string | null;
  imageSmall: string | null;
  imageLarge: string | null;
  regulationMark: string | null;
  legalities: Legalities;
}

function safeParseArray<T>(raw: string | null | undefined, fallback: T[]): T[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeParseObject<T extends object>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function toCardView(c: PrismaCard): CardView {
  return {
    id: c.id,
    name: c.name,
    supertype: c.supertype,
    subtype: c.subtype,
    hp: c.hp,
    types: safeParseArray<string>(c.types, []),
    evolvesFrom: c.evolvesFrom,
    evolvesTo: safeParseArray<string>(c.evolvesTo, []),
    abilities: safeParseArray<Ability>(c.abilities, []),
    attacks: safeParseArray<Attack>(c.attacks, []),
    weaknesses: safeParseArray<Weakness>(c.weaknesses, []),
    retreatCost: c.retreatCost,
    setName: c.setName,
    setId: c.setId,
    number: c.number,
    rarity: c.rarity,
    imageSmall: c.imageSmall,
    imageLarge: c.imageLarge,
    regulationMark: c.regulationMark,
    legalities: safeParseObject<Legalities>(c.legalities, {})
  };
}

export function isBasicEnergy(card: { supertype: string; subtype: string | null; name: string }): boolean {
  if (card.supertype !== "Energy") return false;
  if (card.subtype && card.subtype.toLowerCase().includes("basic")) return true;
  // Common basic energies have these names; treat unknown energies as non-basic.
  return /^(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy) Energy$/i.test(
    card.name
  );
}

export function copyLimit(card: { supertype: string; subtype: string | null; name: string }): number {
  // Basic Energy: unlimited (use 60 as a deck-size cap proxy).
  if (isBasicEnergy(card)) return 60;
  // ACE SPEC and Radiant Pokémon: 1 per deck.
  const sub = (card.subtype ?? "").toLowerCase();
  if (sub.includes("ace spec") || sub.includes("radiant")) return 1;
  return 4;
}

export type Format = "standard" | "expanded" | "any";

/**
 * Returns true if `card` is legal in the requested format. Basic energies are
 * always legal. For typed formats we require an explicit "Legal" string from
 * the legalities map (matches pokemontcg.io schema). "any" disables filtering.
 *
 * Phase 2 will replace this with a snapshot-aware lookup (date + format),
 * but the call sites here are the seam.
 */
export function isFormatLegal(card: CardView, format: Format): boolean {
  if (format === "any") return true;
  if (isBasicEnergy(card)) return true;
  const status = format === "standard" ? card.legalities.standard : card.legalities.expanded;
  return status === "Legal";
}
