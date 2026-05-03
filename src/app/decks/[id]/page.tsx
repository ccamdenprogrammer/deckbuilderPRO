import { notFound, redirect } from "next/navigation";
import Header from "@/components/Header";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toCardView } from "@/lib/cards";
import { validateSlots } from "@/lib/deck/generator";
import { formatDecklist } from "@/lib/deck/format";
import DeckActions from "./DeckActions";
import DeckEditor from "./DeckEditor";

export default async function DeckPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const deck = await prisma.deck.findUnique({
    where: { id: params.id },
    include: { cards: { include: { card: true } } }
  });
  if (!deck || deck.userId !== user.id) notFound();

  const slots = deck.cards.map((c) => ({
    quantity: c.quantity,
    card: toCardView(c.card)
  }));

  const total = slots.reduce((n, s) => n + s.quantity, 0);

  const decklistText = formatDecklist(
    slots.map((s) => ({
      quantity: s.quantity,
      card: {
        name: s.card.name,
        supertype: s.card.supertype,
        setId: s.card.setId,
        number: s.card.number
      }
    }))
  );

  const legality = validateSlots(slots, { format: "standard" });

  return (
    <main>
      <Header />
      <div className="max-w-6xl mx-auto px-6 py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">{deck.name}</h1>
            <p className="text-white/60 mt-1">
              {deck.scenario} · {total}/60 cards · saved{" "}
              {new Date(deck.createdAt).toLocaleString()}
            </p>
          </div>
          <DeckActions id={deck.id} decklist={decklistText} />
        </div>

        <div
          className={`card-panel mt-6 ${
            legality.ok ? "border-emerald-500/40 bg-emerald-500/5" : "border-yellow-500/40 bg-yellow-500/5"
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`badge ${
                legality.ok
                  ? "bg-emerald-500/20 text-emerald-200"
                  : "bg-yellow-500/20 text-yellow-200"
              }`}
            >
              {legality.ok ? "✓ Standard legal" : "⚠ Issues"}
            </span>
            <span className="text-xs text-white/50">
              Deterministic check — see ARCHITECTURE.md
            </span>
          </div>
          {!legality.ok && (
            <ul className="mt-3 text-sm text-yellow-100/90 list-disc list-inside space-y-1">
              {legality.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>

        {deck.explanation && (
          <div className="card-panel mt-6 whitespace-pre-line text-white/80">
            <h2 className="font-semibold mb-2">Strategy</h2>
            {deck.explanation}
          </div>
        )}

        <DeckEditor
          deckId={deck.id}
          initialName={deck.name}
          initialSlots={slots.map((s) => ({
            cardId: s.card.id,
            name: s.card.name,
            supertype: s.card.supertype,
            subtype: s.card.subtype,
            setName: s.card.setName,
            number: s.card.number,
            imageSmall: s.card.imageSmall,
            quantity: s.quantity
          }))}
        />
      </div>
    </main>
  );
}
