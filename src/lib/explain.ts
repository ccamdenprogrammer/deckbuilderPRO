// Deck explanation service.
//
// Calls OpenAI when OPENAI_API_KEY is set; otherwise returns a
// deterministic template explanation built from generator metadata.
// The deterministic fallback keeps the product useful in dev/no-key mode and
// matches the deep-research recommendation: "deterministic generation first,
// LLM narration second."

import OpenAI from "openai";
import type { GeneratedDeck } from "@/lib/deck/generator";

export interface ExplanationInput {
  deckName: string;
  scenario: GeneratedDeck["scenario"];
  strategy: GeneratedDeck["strategy"];
  pokemonCount: number;
  trainerCount: number;
  energyCount: number;
  totalCards: number;
  warnings: string[];
  slots: Array<{
    name: string;
    supertype: string;
    quantity: number;
    reason: string;
  }>;
}

export interface Explanation {
  summary: string;
  howItWorks: string;
  earlyGame: string;
  weaknesses: string;
  source: "openai" | "template";
}

const SCENARIO_BLURB: Record<GeneratedDeck["scenario"], string> = {
  aggro: "an aggressive race deck that closes games fast with low-cost attacks",
  control: "a control deck that disrupts the opponent and outlasts them",
  beginner: "a friendly, simple deck focused on a single Stage-1 evolution line"
};

function templateExplanation(input: ExplanationInput): Explanation {
  const attacker = input.strategy.primaryAttacker ?? "your strongest Pokémon";
  const types = input.strategy.types.length ? input.strategy.types.join(" / ") : "varied";

  const pokeNames = input.slots
    .filter((s) => s.supertype === "Pokémon")
    .slice(0, 4)
    .map((s) => `${s.quantity}× ${s.name}`)
    .join(", ");
  const trainerNames = input.slots
    .filter((s) => s.supertype === "Trainer")
    .slice(0, 3)
    .map((s) => s.name)
    .join(", ");

  const summary = `"${input.deckName}" is ${SCENARIO_BLURB[input.scenario]} centered on ${attacker} (${types}). It runs ${input.pokemonCount} Pokémon, ${input.trainerCount} Trainers, and ${input.energyCount} Energy.`;

  const howItWorks = `Bench ${attacker} early using its evolution line if needed. Pokémon include ${pokeNames || "a small core"}; lean on Trainers like ${trainerNames || "your best draw support"} to find pieces fast. Attach matching Energy each turn to reach the primary attack as soon as possible.`;

  const earlyGame =
    input.scenario === "aggro"
      ? `Mulligan into a Basic Pokémon, attach Energy turn 1, and start swinging by turn 2. Ignore set-up plays that don't put damage on the board.`
      : input.scenario === "control"
        ? `Open with draw support to dig for disruption. Use your removal/healing to invalidate opposing setups; trade prizes patiently.`
        : `Open with the Basic for ${attacker}, evolve on turn 2, and start attacking on turn 3. Don't worry about advanced plays — repetition wins games.`;

  const weakWarn = input.warnings.length
    ? `Caveats: ${input.warnings.join(" ")}`
    : "";
  const weaknesses = `Likely weak to decks that one-shot ${attacker} or run heavy Energy denial. Watch out for opposing Boss/gust effects on your bench. ${weakWarn}`.trim();

  return { summary, howItWorks, earlyGame, weaknesses, source: "template" };
}

function buildPrompt(input: ExplanationInput): { system: string; user: string } {
  const list = input.slots
    .map((s) => `${s.quantity}x ${s.name} (${s.supertype})`)
    .join("\n");

  const system = `You are a competitive Pokémon TCG coach. Explain decks in a tight, structured way: clear plan, key turns, and weaknesses. Never invent cards that aren't in the list. Output JSON only.`;

  const user = `Deck name: ${input.deckName}
Scenario: ${input.scenario}
Counts: ${input.pokemonCount} Pokémon, ${input.trainerCount} Trainers, ${input.energyCount} Energy (total ${input.totalCards}).
Primary attacker: ${input.strategy.primaryAttacker ?? "unknown"}.

Decklist:
${list}

Return JSON with exactly these keys:
{
  "summary": "1-2 sentence elevator pitch",
  "howItWorks": "the deck's plan and key combos in 2-3 sentences",
  "earlyGame": "what to prioritize on turns 1-3 in 1-2 sentences",
  "weaknesses": "matchups or shortcomings the user should know about, 1-2 sentences"
}`;

  return { system, user };
}

export async function explainDeck(input: ExplanationInput): Promise<Explanation> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return templateExplanation(input);

  try {
    const client = new OpenAI({ apiKey });
    const { system, user } = buildPrompt(input);
    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user }
      ],
      response_format: { type: "json_object" },
      temperature: 0.4,
      max_tokens: 600
    });
    const raw = completion.choices[0]?.message?.content;
    if (!raw) return templateExplanation(input);
    const parsed = JSON.parse(raw) as Partial<Explanation>;
    return {
      summary: parsed.summary ?? "",
      howItWorks: parsed.howItWorks ?? "",
      earlyGame: parsed.earlyGame ?? "",
      weaknesses: parsed.weaknesses ?? "",
      source: "openai"
    };
  } catch (err) {
    console.error("OpenAI explanation failed, falling back to template:", err);
    return templateExplanation(input);
  }
}
