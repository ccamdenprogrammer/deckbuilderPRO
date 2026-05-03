import { redirect } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [collectionCount, decks, sub] = await Promise.all([
    prisma.userCard.aggregate({
      where: { userId: user.id },
      _sum: { quantity: true }
    }),
    prisma.deck.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { _count: { select: { cards: true } } }
    }),
    prisma.subscription.findUnique({ where: { userId: user.id } })
  ]);

  const totalCards = collectionCount._sum.quantity ?? 0;
  const plan = sub?.plan ?? "free";

  return (
    <main>
      <Header />
      <div className="max-w-6xl mx-auto px-6 py-10">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-white/60 mt-1">Welcome back, {user.email}.</p>

        <div className="grid md:grid-cols-3 gap-4 mt-8">
          <Stat label="Cards in collection" value={totalCards.toString()} />
          <Stat label="Saved decks" value={decks.length.toString()} />
          <Stat label="Subscription" value={plan.toUpperCase()} />
        </div>

        <div className="grid md:grid-cols-2 gap-6 mt-10">
          <Link
            href="/collection"
            className="card-panel hover:border-brand-500/50 transition-colors"
          >
            <h2 className="text-lg font-semibold mb-1">Manage your collection →</h2>
            <p className="text-sm text-white/60">
              Add cards manually, upload a CSV, or import a JSON list.
            </p>
          </Link>
          <Link
            href="/generate"
            className="card-panel hover:border-brand-500/50 transition-colors"
          >
            <h2 className="text-lg font-semibold mb-1">Generate a deck →</h2>
            <p className="text-sm text-white/60">
              Pick a scenario and let the engine assemble a legal 60-card deck
              from what you own.
            </p>
          </Link>
        </div>

        <div className="mt-10">
          <h2 className="text-xl font-semibold mb-4">Recent decks</h2>
          {decks.length === 0 ? (
            <div className="card-panel text-center py-8">
              <p className="text-white/80">No saved decks yet.</p>
              <p className="text-sm text-white/50 mt-1">
                {totalCards === 0
                  ? "Start by adding cards to your collection, then generate a deck."
                  : "You have cards in your collection — try generating a deck."}
              </p>
              <Link
                href={totalCards === 0 ? "/collection" : "/generate"}
                className="btn-primary mt-4 inline-flex"
              >
                {totalCards === 0 ? "Add cards" : "Generate a deck"}
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {decks.map((d) => (
                <Link
                  key={d.id}
                  href={`/decks/${d.id}`}
                  className="block card-panel hover:border-brand-500/50"
                >
                  <div className="flex justify-between">
                    <span className="font-medium">{d.name}</span>
                    <span className="badge bg-white/10 text-white/70">{d.scenario}</span>
                  </div>
                  <p className="text-sm text-white/50 mt-1">
                    {d._count.cards} unique cards · {new Date(d.createdAt).toLocaleDateString()}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card-panel">
      <p className="text-sm text-white/60">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
    </div>
  );
}
