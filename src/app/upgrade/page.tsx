"use client";

import { useState } from "react";
import Header from "@/components/Header";

export default function UpgradePage() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function checkout() {
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/billing/checkout", { method: "POST" });
    const json = await res.json();
    setBusy(false);
    if (json.ok && json.data?.url) {
      window.location.href = json.data.url;
      return;
    }
    setMessage(
      json.error ??
        "Stripe is not configured yet. See README for STRIPE_SECRET_KEY + STRIPE_PRICE_ID."
    );
  }

  return (
    <main>
      <Header />
      <div className="max-w-2xl mx-auto px-6 py-16">
        <h1 className="text-3xl font-bold">Upgrade to Premium</h1>
        <p className="text-white/60 mt-2">
          Unlimited saved decks, advanced AI explanations, multiple scenarios per deck.
        </p>

        <div className="grid md:grid-cols-2 gap-4 mt-8">
          <Tier
            title="Free"
            price="$0"
            features={[
              "1 saved deck",
              "Unlimited generations",
              "Template strategy explanations",
              "CSV/JSON upload"
            ]}
          />
          <Tier
            title="Premium"
            price="$8/mo"
            highlight
            features={[
              "Unlimited saved decks",
              "AI strategy explanations (OpenAI)",
              "Multi-scenario comparisons",
              "Future: matchup labs, simulations"
            ]}
            cta={
              <button onClick={checkout} disabled={busy} className="btn-primary w-full">
                {busy ? "Redirecting…" : "Subscribe"}
              </button>
            }
          />
        </div>

        {message && (
          <div className="card-panel border-yellow-500/40 bg-yellow-500/5 text-yellow-200 mt-6 text-sm">
            {message}
          </div>
        )}
      </div>
    </main>
  );
}

function Tier({
  title,
  price,
  features,
  highlight,
  cta
}: {
  title: string;
  price: string;
  features: string[];
  highlight?: boolean;
  cta?: React.ReactNode;
}) {
  return (
    <div
      className={`card-panel ${
        highlight ? "border-brand-500 bg-brand-500/5" : ""
      }`}
    >
      <h2 className="font-semibold text-lg">{title}</h2>
      <p className="text-3xl font-bold mt-1">{price}</p>
      <ul className="mt-4 space-y-1 text-sm text-white/70">
        {features.map((f) => (
          <li key={f}>· {f}</li>
        ))}
      </ul>
      {cta && <div className="mt-5">{cta}</div>}
    </div>
  );
}
