"use client";

import { useEffect, useMemo, useState } from "react";
import Header from "@/components/Header";
import { useToast } from "@/components/ToastProvider";

interface SearchHit {
  id: string;
  name: string;
  supertype: string;
  subtype: string | null;
  setName: string | null;
  number: string | null;
  imageSmall: string | null;
}

interface OwnedItem {
  id: string;
  quantity: number;
  card: {
    id: string;
    name: string;
    supertype: string;
    subtype: string | null;
    setName: string | null;
    number: string | null;
    imageSmall: string | null;
    rarity: string | null;
    regulationMark?: string | null;
  };
}

interface UploadResult {
  summary: { total: number; added: number; merged: number; unresolved: number };
  results: Array<{
    input: { name: string; quantity: number };
    status: "added" | "merged" | "unresolved" | "skipped";
    reason?: string;
  }>;
}

type SuperFilter = "all" | "Pokémon" | "Trainer" | "Energy";

export default function CollectionPage() {
  const [items, setItems] = useState<OwnedItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [uploadText, setUploadText] = useState("");
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<SuperFilter>("all");
  const [nameFilter, setNameFilter] = useState("");
  const [setNameFilterValue, setSetNameFilterValue] = useState<string>("all");
  const [regMarkFilter, setRegMarkFilter] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState(120);
  const { confirm, toast } = useToast();

  const PAGE_SIZE = 120;

  async function reload() {
    const res = await fetch("/api/collection");
    const json = await res.json();
    if (json.ok) setItems(json.data);
  }

  useEffect(() => {
    reload();
  }, []);

  // Debounce search.
  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => {
      setSearching(true);
      const res = await fetch(`/api/cards/search?q=${encodeURIComponent(query)}`);
      const json = await res.json();
      setSearching(false);
      if (json.ok) setHits(json.data);
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  async function add(cardId: string) {
    const res = await fetch("/api/collection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId, quantity: 1 })
    });
    const json = await res.json();
    if (!json.ok) {
      setError(json.error);
      return;
    }
    await reload();
  }

  async function patch(id: string, quantity: number) {
    const res = await fetch(`/api/collection/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity })
    });
    if (!res.ok) {
      const json = await res.json();
      setError(json.error);
      return;
    }
    await reload();
  }

  async function remove(id: string, name: string) {
    const ok = await confirm({
      title: "Remove card",
      message: `Remove ${name} from your collection?`,
      destructive: true,
      confirmLabel: "Remove"
    });
    if (!ok) return;
    const res = await fetch(`/api/collection/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const json = await res.json();
      setError(json.error);
      return;
    }
    toast.success(`${name} removed.`);
    await reload();
  }

  function downloadCsv() {
    if (!items || items.length === 0) return;
    const header = "name,quantity,set,number,supertype";
    const rows = items.map((it) => {
      const escape = (v: string | null | undefined) => {
        const s = (v ?? "").toString();
        return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
      };
      return [
        escape(it.card.name),
        it.quantity.toString(),
        escape(it.card.setName),
        escape(it.card.number),
        escape(it.card.supertype)
      ].join(",");
    });
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `deckbuilderpro-collection-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function upload() {
    setError(null);
    setUploadResult(null);
    if (!uploadText.trim()) return;
    setUploading(true);
    const res = await fetch("/api/collection/upload", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: uploadText
    });
    const json = await res.json();
    setUploading(false);
    if (!json.ok) {
      setError(json.error ?? "Upload failed");
      return;
    }
    setUploadResult(json.data);
    setUploadText("");
    await reload();
  }

  const totals = useMemo(() => {
    if (!items) return { pokemon: 0, trainer: 0, energy: 0, all: 0 };
    let p = 0,
      t = 0,
      e = 0;
    for (const it of items) {
      if (it.card.supertype === "Pokémon") p += it.quantity;
      else if (it.card.supertype === "Trainer") t += it.quantity;
      else if (it.card.supertype === "Energy") e += it.quantity;
    }
    return { pokemon: p, trainer: t, energy: e, all: p + t + e };
  }, [items]);

  // Distinct sets and regulation marks from the user's actual collection.
  // We only offer dropdown options the user can actually filter to, so the
  // selectors don't list every Standard set in the world.
  const distinctSets = useMemo(() => {
    if (!items) return [];
    const sets = new Set<string>();
    for (const it of items) {
      if (it.card.setName) sets.add(it.card.setName);
    }
    return Array.from(sets).sort();
  }, [items]);

  const distinctRegMarks = useMemo(() => {
    if (!items) return [];
    const marks = new Set<string>();
    for (const it of items) {
      if (it.card.regulationMark) marks.add(it.card.regulationMark);
    }
    return Array.from(marks).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    if (!items) return null;
    const q = nameFilter.trim().toLowerCase();
    return items.filter((it) => {
      if (filter !== "all" && it.card.supertype !== filter) return false;
      if (setNameFilterValue !== "all" && it.card.setName !== setNameFilterValue) return false;
      if (regMarkFilter !== "all" && it.card.regulationMark !== regMarkFilter) return false;
      if (q && !it.card.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, filter, nameFilter, setNameFilterValue, regMarkFilter]);

  const visibleItems = useMemo(() => {
    if (!filteredItems) return null;
    return filteredItems.slice(0, visibleCount);
  }, [filteredItems, visibleCount]);

  // Reset paging on filter change so users don't end up on a now-empty page.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, nameFilter, setNameFilterValue, regMarkFilter]);

  return (
    <main>
      <Header />
      <div className="max-w-6xl mx-auto px-6 py-10">
        <h1 className="text-3xl font-bold mb-2">Collection</h1>
        <p className="text-white/60 mb-6">
          {totals.all} cards: {totals.pokemon} Pokémon, {totals.trainer} Trainers,{" "}
          {totals.energy} Energy.
        </p>

        {error && (
          <div className="card-panel border-red-500/40 bg-red-500/5 text-red-300 mb-6">
            {error}
            <button onClick={() => setError(null)} className="ml-3 underline">
              dismiss
            </button>
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-6 mb-10">
          {/* Search & add */}
          <section className="card-panel">
            <h2 className="font-semibold mb-3">Search & add</h2>
            <input
              className="input"
              placeholder="Type a card name (e.g. Pikachu, Boss's Orders)…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="mt-3 max-h-72 overflow-auto divide-y divide-white/5">
              {searching && <p className="text-white/50 text-sm py-2">Searching…</p>}
              {!searching && query.length >= 2 && hits.length === 0 && (
                <p className="text-white/50 text-sm py-2">
                  No matches for "{query}". Try a shorter or different spelling.
                </p>
              )}
              {hits.map((h) => (
                <button
                  key={h.id}
                  onClick={() => add(h.id)}
                  className="w-full flex gap-3 items-center py-2 hover:bg-white/5 rounded text-left px-1"
                >
                  {h.imageSmall ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={h.imageSmall}
                      alt=""
                      className="w-10 h-14 object-cover rounded"
                    />
                  ) : (
                    <div className="w-10 h-14 bg-white/5 rounded" />
                  )}
                  <div className="flex-1">
                    <p className="text-sm font-medium">{h.name}</p>
                    <p className="text-xs text-white/50">
                      {h.supertype} · {h.setName ?? "—"} {h.number ? `#${h.number}` : ""}
                    </p>
                  </div>
                  <span className="text-brand-500 text-xs">+ Add</span>
                </button>
              ))}
            </div>
          </section>

          {/* Upload */}
          <section className="card-panel">
            <h2 className="font-semibold mb-3">Bulk upload (CSV or JSON)</h2>
            <p className="text-sm text-white/60 mb-2">
              CSV columns: <code className="text-white/80">name,quantity[,set]</code>. Or paste a
              JSON array like <code>[{"{"}"name":"Pikachu","count":4{"}"}]</code>.
            </p>
            <textarea
              className="input min-h-[140px] font-mono text-xs"
              placeholder={`name,quantity\nPikachu,4\nRare Candy,2`}
              value={uploadText}
              onChange={(e) => setUploadText(e.target.value)}
            />
            <button
              onClick={upload}
              disabled={uploading || !uploadText.trim()}
              className="btn-primary mt-3"
            >
              {uploading ? "Uploading…" : "Upload"}
            </button>
            {uploadResult && (
              <div className="mt-4 text-sm">
                <p className="text-white/80">
                  {uploadResult.summary.added} added · {uploadResult.summary.merged} merged ·{" "}
                  {uploadResult.summary.unresolved} unresolved
                </p>
                {uploadResult.summary.unresolved > 0 && (
                  <details className="mt-2 text-xs text-white/60">
                    <summary className="cursor-pointer">Unresolved rows</summary>
                    <ul className="mt-1 space-y-1">
                      {uploadResult.results
                        .filter((r) => r.status === "unresolved")
                        .map((r, i) => (
                          <li key={i}>
                            {r.input.name} ({r.input.quantity}) — {r.reason}
                          </li>
                        ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </section>
        </div>

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold">Your cards</h2>
          {items && items.length > 0 && (
            <button onClick={downloadCsv} className="btn-secondary text-sm py-1 px-3">
              Download CSV
            </button>
          )}
        </div>
        {items && items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {(["all", "Pokémon", "Trainer", "Energy"] as SuperFilter[]).map((opt) => (
              <button
                key={opt}
                onClick={() => setFilter(opt)}
                className={`badge px-3 py-1 cursor-pointer transition-colors ${
                  filter === opt
                    ? "bg-brand-500/30 text-brand-100"
                    : "bg-white/5 text-white/60 hover:bg-white/10"
                }`}
              >
                {opt === "all" ? `All (${totals.all})` : `${opt} (${
                  opt === "Pokémon"
                    ? totals.pokemon
                    : opt === "Trainer"
                      ? totals.trainer
                      : totals.energy
                })`}
              </button>
            ))}
            <input
              className="input max-w-xs ml-auto"
              placeholder="Filter by name…"
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
            />
          </div>
        )}
        {items && items.length > 0 && (distinctSets.length > 1 || distinctRegMarks.length > 1) && (
          <div className="flex flex-wrap items-center gap-3 mb-4">
            {distinctSets.length > 1 && (
              <label className="text-sm text-white/60 flex items-center gap-2">
                Set
                <select
                  className="input py-1 text-sm"
                  value={setNameFilterValue}
                  onChange={(e) => setSetNameFilterValue(e.target.value)}
                >
                  <option value="all">All sets</option>
                  {distinctSets.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {distinctRegMarks.length > 1 && (
              <label className="text-sm text-white/60 flex items-center gap-2">
                Regulation
                <select
                  className="input py-1 text-sm"
                  value={regMarkFilter}
                  onChange={(e) => setRegMarkFilter(e.target.value)}
                >
                  <option value="all">All marks</option>
                  {distinctRegMarks.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        {!items && <p className="text-white/50">Loading…</p>}
        {items && items.length === 0 && (
          <div className="card-panel text-center py-10">
            <p className="text-lg font-medium">Your collection is empty</p>
            <p className="text-sm text-white/60 mt-1 max-w-md mx-auto">
              Search for cards above to add them one at a time, or paste a CSV / JSON list into
              the bulk upload box. Once you have a few dozen cards, head to Generate.
            </p>
          </div>
        )}
        {filteredItems && items && items.length > 0 && filteredItems.length === 0 && (
          <div className="card-panel text-white/60">No cards match this filter.</div>
        )}
        {visibleItems && visibleItems.length > 0 && (
          <div className="grid md:grid-cols-3 gap-3">
            {visibleItems.map((it) => (
              <div key={it.id} className="card-panel flex gap-3 items-center p-3">
                {it.card.imageSmall ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={it.card.imageSmall}
                    alt=""
                    className="w-12 h-16 object-cover rounded"
                  />
                ) : (
                  <div className="w-12 h-16 bg-white/5 rounded" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{it.card.name}</p>
                  <p className="text-xs text-white/50">
                    {it.card.supertype}
                    {it.card.subtype ? ` · ${it.card.subtype}` : ""}
                  </p>
                  <p className="text-xs text-white/40 truncate">
                    {it.card.setName ?? "—"} {it.card.number ? `#${it.card.number}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => patch(it.id, Math.max(0, it.quantity - 1))}
                    className="w-7 h-7 rounded bg-white/5 hover:bg-white/10"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm font-medium">{it.quantity}</span>
                  <button
                    onClick={() => patch(it.id, it.quantity + 1)}
                    className="w-7 h-7 rounded bg-white/5 hover:bg-white/10"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                  <button
                    onClick={() => remove(it.id, it.card.name)}
                    className="w-7 h-7 ml-1 rounded text-red-300/70 bg-white/5 hover:bg-red-500/20 hover:text-red-200"
                    aria-label={`Remove ${it.card.name}`}
                    title="Remove from collection"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {filteredItems && visibleItems && filteredItems.length > visibleItems.length && (
          <div className="mt-6 flex items-center justify-center">
            <button
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              className="btn-secondary"
            >
              Load more ({filteredItems.length - visibleItems.length} remaining)
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
