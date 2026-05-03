import Link from "next/link";
import Header from "@/components/Header";

export default function Landing() {
  return (
    <main>
      <Header />
      <section className="max-w-5xl mx-auto px-6 py-16">
        <h1 className="text-5xl md:text-6xl font-bold tracking-tight">
          Turn your <span className="text-brand-500">Pokémon TCG collection</span>
          <br /> into decks that actually work.
        </h1>
        <p className="mt-6 text-lg text-white/70 max-w-2xl">
          DeckbuilderPRO scans the cards you own, applies real legality rules,
          and builds optimized decks for the way you want to play — aggro,
          control, or beginner-friendly. Every deck comes with an AI-written
          strategy guide.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/register" className="btn-primary text-base px-6 py-3">
            Start building free
          </Link>
          <Link href="/login" className="btn-secondary text-base px-6 py-3">
            I already have an account
          </Link>
        </div>

        <div className="mt-20 grid gap-6 md:grid-cols-3">
          <Feature
            title="Collection-aware"
            body="Upload via CSV or build manually. We resolve cards against the official Pokémon TCG database, including set and printing."
          />
          <Feature
            title="Scenario engine"
            body="Aggro pressure, control disruption, or beginner consistency — each scenario uses different scoring weights and ratios."
          />
          <Feature
            title="AI explanations"
            body="Every deck ships with a plain-English strategy: how it works, the early-game plan, and what beats it."
          />
        </div>

        <div className="mt-20 card-panel">
          <h2 className="text-xl font-semibold mb-2">Why this isn't just a CRUD app</h2>
          <p className="text-white/70">
            DeckbuilderPRO is a hybrid of a constraint solver, a heuristic
            optimizer, and an AI coach. It enforces deck legality (60 cards,
            4-copy cap, ≥1 Basic, ACE SPEC and Radiant rules), scores each card
            on attack efficiency, consistency, evolution viability, and synergy,
            then fills the deck along scenario-specific ratios. That's the moat.
          </p>
        </div>
      </section>
    </main>
  );
}

function Feature({ title, body }: { title: string; body: string }) {
  return (
    <div className="card-panel">
      <h3 className="font-semibold text-brand-500 mb-2">{title}</h3>
      <p className="text-sm text-white/70">{body}</p>
    </div>
  );
}
