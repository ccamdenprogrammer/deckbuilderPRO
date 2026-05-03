import { redirect } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function DecksPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const decks = await prisma.deck.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { cards: true } } }
  });

  return (
    <main>
      <Header />
      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold">Saved decks</h1>
          <Link href="/generate" className="btn-primary">
            + New deck
          </Link>
        </div>

        {decks.length === 0 ? (
          <div className="card-panel text-center py-12">
            <p className="text-lg font-medium">No saved decks yet</p>
            <p className="text-sm text-white/60 mt-1 max-w-md mx-auto">
              Generate a deck from your collection. Once you save it, it'll show up here so you
              can revisit, edit, and export the decklist.
            </p>
            <Link href="/generate" className="btn-primary mt-5 inline-flex">
              Generate your first deck
            </Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {decks.map((d) => (
              <Link
                key={d.id}
                href={`/decks/${d.id}`}
                className="card-panel hover:border-brand-500/50 block"
              >
                <div className="flex items-start justify-between">
                  <h2 className="font-semibold">{d.name}</h2>
                  <span className="badge bg-white/10 text-white/70">{d.scenario}</span>
                </div>
                <p className="text-sm text-white/50 mt-1">
                  {d._count.cards} unique cards · {new Date(d.createdAt).toLocaleString()}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
