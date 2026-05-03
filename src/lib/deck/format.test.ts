import { describe, expect, it } from "vitest";
import { formatDecklist } from "@/lib/deck/format";

describe("formatDecklist", () => {
  it("groups by supertype with totals", () => {
    const out = formatDecklist([
      {
        card: { name: "Pikachu", supertype: "Pokémon", setId: "par", number: "50" },
        quantity: 4
      },
      {
        card: { name: "Iono", supertype: "Trainer", setId: "pal", number: "185" },
        quantity: 4
      },
      {
        card: { name: "Lightning Energy", supertype: "Energy", setId: null, number: null },
        quantity: 14
      }
    ]);
    expect(out).toContain("Pokémon: 4\n4 Pikachu PAR 50");
    expect(out).toContain("Trainer: 4\n4 Iono PAL 185");
    expect(out).toContain("Energy: 14\n14 Lightning Energy");
  });

  it("falls back to name-only when set/number is missing", () => {
    const out = formatDecklist([
      {
        card: { name: "Mystery Card", supertype: "Trainer", setId: null, number: null },
        quantity: 2
      }
    ]);
    expect(out).toContain("2 Mystery Card");
    expect(out).not.toContain("undefined");
  });

  it("skips empty groups", () => {
    const out = formatDecklist([
      {
        card: { name: "Pikachu", supertype: "Pokémon", setId: "par", number: "50" },
        quantity: 4
      }
    ]);
    expect(out).toContain("Pokémon");
    expect(out).not.toContain("Trainer");
    expect(out).not.toContain("Energy");
  });
});
