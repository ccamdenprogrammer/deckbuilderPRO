"use client";

// Client-side editor for a saved deck.
//
// Displays slots in view mode by default; toggling Edit lets the user rename,
// change quantities, remove slots, and save. Save calls PATCH /api/deck/[id]
// with the new name + slot list.
//
// Re-validation is delegated to the server (the API rejects unknown card IDs
// and out-of-range quantities). This page just shows the user's edits live;
// the legality banner refreshes after save via router.refresh().

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ToastProvider";

export interface EditorSlot {
  cardId: string;
  name: string;
  supertype: string;
  subtype: string | null;
  setName: string | null;
  number: string | null;
  imageSmall: string | null;
  quantity: number;
}

const COPY_CAP_DEFAULT = 4;
function copyCapFor(s: EditorSlot): number {
  // Mirror src/lib/cards.ts:copyLimit on the client (kept light to avoid
  // bundling Prisma types). Basic energies are uncapped; ACE SPEC / Radiant
  // are 1-of.
  const sub = (s.subtype ?? "").toLowerCase();
  if (s.supertype === "Energy" && sub.includes("basic")) return 60;
  if (sub.includes("ace spec") || sub.includes("radiant")) return 1;
  return COPY_CAP_DEFAULT;
}

export default function DeckEditor({
  deckId,
  initialName,
  initialSlots
}: {
  deckId: string;
  initialName: string;
  initialSlots: EditorSlot[];
}) {
  const router = useRouter();
  const { toast, confirm } = useToast();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(initialName);
  const [slots, setSlots] = useState<EditorSlot[]>(initialSlots);
  const [saving, setSaving] = useState(false);

  const groups = useMemo(() => ({
    Pokémon: slots.filter((s) => s.supertype === "Pokémon"),
    Trainer: slots.filter((s) => s.supertype === "Trainer"),
    Energy: slots.filter((s) => s.supertype === "Energy")
  }), [slots]);

  const total = slots.reduce((n, s) => n + s.quantity, 0);

  function setQuantity(cardId: string, q: number) {
    setSlots((cur) =>
      cur
        .map((s) => (s.cardId === cardId ? { ...s, quantity: q } : s))
        .filter((s) => s.quantity > 0)
    );
  }

  async function removeSlot(cardId: string, name: string) {
    const ok = await confirm({
      title: "Remove from deck",
      message: `Remove ${name} from this deck?`,
      destructive: true,
      confirmLabel: "Remove"
    });
    if (!ok) return;
    setSlots((cur) => cur.filter((s) => s.cardId !== cardId));
  }

  function cancel() {
    setName(initialName);
    setSlots(initialSlots);
    setEditing(false);
  }

  async function save() {
    if (slots.length === 0) {
      toast.error("Deck must have at least one card.");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/deck/${deckId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        slots: slots.map((s) => ({ cardId: s.cardId, quantity: s.quantity }))
      })
    });
    setSaving(false);
    const json = await res.json();
    if (!res.ok || !json.ok) {
      toast.error(json.error ?? "Save failed.");
      return;
    }
    toast.success("Deck updated.");
    setEditing(false);
    router.refresh();
  }

  return (
    <>
      <div data-print-hide className="card-panel mt-6 flex flex-wrap items-center justify-between gap-3">
        {editing ? (
          <>
            <input
              className="input max-w-md"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Deck name"
            />
            <div className="flex gap-2">
              <button onClick={cancel} className="btn-secondary" disabled={saving}>
                Cancel
              </button>
              <button onClick={save} className="btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-white/60">
              Editing this deck lets you change its name, adjust card quantities, or remove cards.
            </p>
            <button onClick={() => setEditing(true)} className="btn-secondary">
              Edit deck
            </button>
          </>
        )}
      </div>

      {editing && (
        <p className="mt-3 text-xs text-white/40">
          Total: {total}/60 cards. Save will overwrite the saved deck.
        </p>
      )}

      <div className="grid md:grid-cols-3 gap-6 mt-6">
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
                      {!editing && `${s.quantity}× `}{s.name}
                    </p>
                    <p className="text-xs text-white/50">{s.subtype ?? ""}</p>
                    <p className="text-xs text-white/40">
                      {s.setName ?? ""} {s.number ? `#${s.number}` : ""}
                    </p>
                  </div>
                  {editing && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setQuantity(s.cardId, Math.max(0, s.quantity - 1))}
                        className="w-7 h-7 rounded bg-white/5 hover:bg-white/10"
                        aria-label="Decrease"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-sm font-medium">{s.quantity}</span>
                      <button
                        onClick={() =>
                          setQuantity(s.cardId, Math.min(copyCapFor(s), s.quantity + 1))
                        }
                        className="w-7 h-7 rounded bg-white/5 hover:bg-white/10"
                        aria-label="Increase"
                      >
                        +
                      </button>
                      <button
                        onClick={() => removeSlot(s.cardId, s.name)}
                        className="w-7 h-7 ml-1 rounded text-red-300/70 bg-white/5 hover:bg-red-500/20 hover:text-red-200"
                        aria-label={`Remove ${s.name}`}
                        title="Remove from deck"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </li>
              ))}
              {gslots.length === 0 && <li className="text-sm text-white/40">None.</li>}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
