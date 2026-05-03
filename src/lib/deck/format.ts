// Plain-text decklist export.
//
// Output format mirrors the Pokémon TCG Live deck-editor import format:
//
//   Pokémon: 16
//   4 Pikachu PAR 50
//   ...
//
//   Trainer: 30
//   4 Iono PAL 185
//   ...
//
//   Energy: 14
//   14 Lightning Energy
//
// The set code + collector number are best-effort — if either is missing on a
// card, we fall back to "name only", which TCG Live's import will surface as
// a resolution prompt rather than an error.

export interface DeckSlot {
  card: {
    name: string;
    supertype: string;
    setId: string | null;
    number: string | null;
  };
  quantity: number;
}

function setCode(setId: string | null | undefined): string | null {
  if (!setId) return null;
  // pokemontcg.io uses lowercase set IDs like "sv4"; TCG Live uses uppercase
  // codes like "PAR". We don't have a perfect mapping so we uppercase as a
  // best-effort. Phase 2 will introduce a set-code translation table.
  return setId.toUpperCase();
}

function lineFor(slot: DeckSlot): string {
  const code = setCode(slot.card.setId);
  if (code && slot.card.number) {
    return `${slot.quantity} ${slot.card.name} ${code} ${slot.card.number}`;
  }
  return `${slot.quantity} ${slot.card.name}`;
}

export function formatDecklist(slots: DeckSlot[]): string {
  const groups: Record<string, DeckSlot[]> = {
    Pokémon: [],
    Trainer: [],
    Energy: []
  };
  for (const s of slots) {
    if (groups[s.card.supertype]) groups[s.card.supertype].push(s);
  }

  const lines: string[] = [];
  for (const [label, gslots] of Object.entries(groups)) {
    if (gslots.length === 0) continue;
    const total = gslots.reduce((n, s) => n + s.quantity, 0);
    lines.push(`${label}: ${total}`);
    for (const s of gslots) {
      lines.push(lineFor(s));
    }
    lines.push("");
  }
  // Trailing newline trim.
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines.join("\n");
}
