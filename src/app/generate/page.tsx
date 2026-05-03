"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";

type Scenario = "aggro" | "control" | "beginner";

// Mirrors TARGET_RATIOS in src/lib/deck/generator.ts.
const TARGET_RATIOS: Record<Scenario, { pokemon: number; trainer: number; energy: number }> = {
  aggro: { pokemon: 18, trainer: 28, energy: 14 },
  control: { pokemon: 14, trainer: 32, energy: 14 },
  beginner: { pokemon: 18, trainer: 27, energy: 15 }
};

interface Slot {
  cardId: string;
  name: string;
  supertype: string;
  subtype: string | null;
  imageSmall: string | null;
  quantity: number;
  reason: string;
}

interface Suggestion {
  cardId: string;
  name: string;
  supertype: string;
  subtype: string | null;
  imageSmall: string | null;
  score: number;
  reason: string;
}

interface GeneratedDeck {
  scenario: Scenario;
  totalCards: number;
  pokemonCount: number;
  trainerCount: number;
  energyCount: number;
  warnings: string[];
  strategy: { primaryAttacker?: string; types: string[]; notes: string[] };
  slots: Slot[];
  suggestions?: Suggestion[];
}

interface Explanation {
  summary: string;
  howItWorks: string;
  earlyGame: string;
  weaknesses: string;
  source: "openai" | "template";
}

const SCENARIOS: Array<{
  key: Scenario;
  title: string;
  body: string;
}> = [
  {
    key: "aggro",
    title: "Aggro",
    body: "Race to win. Low-cost attacks, fast evolution, high early damage."
  },
  {
    key: "control",
    title: "Control",
    body: "Outlast and disrupt. Healing, stall mechanics, opponent denial."
  },
  {
    key: "beginner",
    title: "Beginner",
    body: "Simple play patterns. Single Stage-1 line, lots of draw support."
  }
];

export default function GeneratePage() {
  const [scenario, setScenario] = useState<Scenario>("aggro");
  const [deck, setDeck] = useState<GeneratedDeck | null>(null);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [busy, setBusy] = useState(false);
  const [explainBusy, setExplainBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deckName, setDeckName] = useState("");
  const router = useRouter();

  async function generate() {
    setError(null);
    setExplanation(null);
    setBusy(true);
    const res = await fetch("/api/deck/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario })
    });
    const json = await res.json();
    setBusy(false);
    if (!json.ok) {
      setError(json.error ?? "Generation failed");
      return;
    }
    setDeck(json.data);
    setDeckName(
      `${scenario[0].toUpperCase()}${scenario.slice(1)} — ${json.data.strategy.primaryAttacker ?? "deck"}`
    );
  }

  async function explain() {
    if (!deck) return;
    setExplainBusy(true);
    const res = await fetch("/api/deck/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deckName: deckName || "Untitled",
        scenario: deck.scenario,
        strategy: deck.strategy,
        pokemonCount: deck.pokemonCount,
        trainerCount: deck.trainerCount,
        energyCount: deck.energyCount,
        totalCards: deck.totalCards,
        warnings: deck.warnings,
        slots: deck.slots.map((s) => ({
          name: s.name,
          supertype: s.supertype,
          quantity: s.quantity,
          reason: s.reason
        }))
      })
    });
    const json = await res.json();
    setExplainBusy(false);
    if (!json.ok) {
      setError(json.error ?? "Explanation failed");
      return;
    }
    setExplanation(json.data);
  }

  async function save() {
    if (!deck) return;
    setError(null);
    setSaveBusy(true);
    const explanationText = explanation
      ? [explanation.summary, explanation.howItWorks, explanation.earlyGame, explanation.weaknesses]
          .filter(Boolean)
          .join("\n\n")
      : null;
    const res = await fetch("/api/deck", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: deckName || "Untitled",
        scenario: deck.scenario,
        isAiGenerated: true,
        explanation: explanationText,
        slots: deck.slots.map((s) => ({ cardId: s.cardId, quantity: s.quantity }))
      })
    });
    const json = await res.json();
    setSaveBusy(false);
    if (!json.ok) {
      setError(json.error ?? "Save failed");
      return;
    }
    router.push(`/decks/${json.data.id}`);
  }

  return (
    <main>
      <Header />
      <div className="max-w-6xl mx-auto px-6 py-10">
        <h1 className="text-3xl font-bold mb-2">Generate a deck</h1>
        <p className="text-white/60 mb-6">
          Pick a scenario. We'll build a legal 60-card deck from your collection.
        </p>

        <div className="grid md:grid-cols-3 gap-3 mb-6">
          {SCENARIOS.map((s) => (
            <button
              key={s.key}
              onClick={() => setScenario(s.key)}
              className={`text-left card-panel transition-colors ${
                scenario === s.key
                  ? "border-brand-500 bg-brand-500/10"
                  : "hover:border-white/30"
              }`}
            >
              <h3 className="font-semibold">{s.title}</h3>
              <p className="text-sm text-white/60 mt-1">{s.body}</p>
            </button>
          ))}
        </div>

        <button onClick={generate} disabled={busy} className="btn-primary">
          {busy ? "Building…" : "Generate deck"}
        </button>

        {error && (
          <div className="card-panel border-red-500/40 bg-red-500/5 text-red-300 mt-6">
            {error}
          </div>
        )}

        {deck && (
          <section className="mt-10 space-y-6">
            <div className="card-panel">
              <div className="flex flex-wrap items-center gap-4 justify-between">
                <div>
                  <h2 className="text-xl font-semibold">
                    Generated deck — {deck.totalCards}/60 cards
                  </h2>
                  <p className="text-white/60 text-sm mt-1">
                    {deck.pokemonCount} Pokémon · {deck.trainerCount} Trainers ·{" "}
                    {deck.energyCount} Energy
                    {deck.strategy.primaryAttacker && (
                      <> · Primary attacker: <strong>{deck.strategy.primaryAttacker}</strong></>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    className="input max-w-xs"
                    placeholder="Deck name"
                    value={deckName}
                    onChange={(e) => setDeckName(e.target.value)}
                  />
                  <button
                    onClick={explain}
                    disabled={explainBusy}
                    className="btn-secondary"
                  >
                    {explainBusy ? "Explaining…" : "Explain strategy"}
                  </button>
                  <button onClick={save} disabled={saveBusy} className="btn-primary">
                    {saveBusy ? "Saving…" : "Save deck"}
                  </button>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <RatioBar label="Pokémon" actual={deck.pokemonCount} target={TARGET_RATIOS[deck.scenario].pokemon} color="bg-brand-500" />
                <RatioBar label="Trainer" actual={deck.trainerCount} target={TARGET_RATIOS[deck.scenario].trainer} color="bg-emerald-500" />
                <RatioBar label="Energy" actual={deck.energyCount} target={TARGET_RATIOS[deck.scenario].energy} color="bg-amber-500" />
              </div>
              {deck.warnings.length > 0 && (
                <div className="mt-4 text-sm text-yellow-300/90">
                  ⚠ {deck.warnings.join(" ")}
                </div>
              )}
            </div>

            {explanation && (
              <div className="card-panel">
                <div className="flex items-center gap-2 mb-3">
                  <h3 className="text-lg font-semibold">Strategy</h3>
                  <span
                    className={`badge ${
                      explanation.source === "openai"
                        ? "bg-brand-500/20 text-brand-100"
                        : "bg-white/10 text-white/70"
                    }`}
                  >
                    {explanation.source === "openai" ? "AI-generated" : "Template"}
                  </span>
                </div>
                <p className="font-medium mb-2">{explanation.summary}</p>
                <ExplainBlock label="How it works" body={explanation.howItWorks} />
                <ExplainBlock label="Early game" body={explanation.earlyGame} />
                <ExplainBlock label="Weaknesses" body={explanation.weaknesses} />
              </div>
            )}

            <DeckList slots={deck.slots} />

            {deck.suggestions && deck.suggestions.length > 0 && (
              <div className="card-panel">
                <h3 className="text-lg font-semibold mb-1">Cards you don't own that would help</h3>
                <p className="text-sm text-white/60 mb-4">
                  Top {deck.suggestions.length} Standard-legal cards ranked for this scenario,
                  excluding what's already in your collection.
                </p>
                <ul className="grid md:grid-cols-2 gap-3">
                  {deck.suggestions.map((s) => (
                    <li key={s.cardId} className="flex gap-3 items-start">
                      {s.imageSmall ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={s.imageSmall}
                          alt=""
                          className="w-12 h-16 object-cover rounded flex-shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-16 bg-white/5 rounded flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{s.name}</p>
                        <p className="text-xs text-white/50">
                          {s.supertype}
                          {s.subtype ? ` · ${s.subtype}` : ""}
                        </p>
                        <p className="text-xs text-white/60 mt-1">{s.reason}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

function RatioBar({
  label,
  actual,
  target,
  color
}: {
  label: string;
  actual: number;
  target: number;
  color: string;
}) {
  const pct = Math.min(100, (actual / Math.max(1, target)) * 100);
  const offTarget = actual !== target;
  return (
    <div>
      <div className="flex justify-between text-xs text-white/60 mb-1">
        <span>{label}</span>
        <span className={offTarget ? "text-yellow-300/80" : ""}>
          {actual} / {target}
        </span>
      </div>
      <div className="h-2 bg-white/5 rounded overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ExplainBlock({ label, body }: { label: string; body: string }) {
  if (!body) return null;
  return (
    <div className="mt-3">
      <p className="text-xs uppercase tracking-wide text-white/50">{label}</p>
      <p className="text-sm mt-1 text-white/80">{body}</p>
    </div>
  );
}

function DeckList({ slots }: { slots: Slot[] }) {
  const groups = {
    Pokémon: slots.filter((s) => s.supertype === "Pokémon"),
    Trainer: slots.filter((s) => s.supertype === "Trainer"),
    Energy: slots.filter((s) => s.supertype === "Energy")
  };
  return (
    <div className="grid md:grid-cols-3 gap-6">
      {Object.entries(groups).map(([group, gslots]) => (
        <div key={group} className="card-panel">
          <h3 className="font-semibold mb-3">
            {group} ({gslots.reduce((n, s) => n + s.quantity, 0)})
          </h3>
          <ul className="space-y-2">
            {gslots.map((s) => (
              <li key={s.cardId} className="flex gap-2 items-start">
                {s.imageSmall ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={s.imageSmall}
                    alt=""
                    className="w-10 h-14 object-cover rounded flex-shrink-0"
                  />
                ) : (
                  <div className="w-10 h-14 bg-white/5 rounded flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">
                    {s.quantity}× {s.name}
                  </p>
                  <p className="text-xs text-white/50">{s.subtype ?? ""}</p>
                  <p className="text-xs text-white/40 mt-0.5 italic">{s.reason}</p>
                </div>
              </li>
            ))}
            {gslots.length === 0 && (
              <li className="text-sm text-white/40">None.</li>
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
