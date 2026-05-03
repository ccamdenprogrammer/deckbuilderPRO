"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ToastProvider";

interface SlotForExport {
  quantity: number;
  card: { name: string; supertype: string; setId: string | null; number: string | null };
}

export default function DeckActions({
  id,
  decklist
}: {
  id: string;
  decklist: string;
}) {
  const router = useRouter();
  const { confirm, toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function copyList() {
    try {
      await navigator.clipboard.writeText(decklist);
      toast.success("Decklist copied to clipboard.");
    } catch {
      window.prompt("Copy decklist:", decklist);
    }
  }

  async function del() {
    const ok = await confirm({
      title: "Delete deck",
      message: "Delete this deck? This can't be undone.",
      destructive: true,
      confirmLabel: "Delete"
    });
    if (!ok) return;
    setBusy(true);
    const res = await fetch(`/api/deck/${id}`, { method: "DELETE" });
    setBusy(false);
    if (res.ok) {
      toast.success("Deck deleted.");
      router.push("/decks");
      router.refresh();
    } else {
      toast.error("Failed to delete deck.");
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={copyList} className="btn-secondary">
        Copy decklist
      </button>
      <button onClick={() => window.print()} className="btn-secondary">
        Print
      </button>
      <button onClick={() => router.push("/generate")} className="btn-secondary">
        New deck
      </button>
      <button onClick={del} disabled={busy} className="btn-danger">
        {busy ? "Deleting…" : "Delete"}
      </button>
    </div>
  );
}

// Re-exported for the server component to type its prop wiring.
export type { SlotForExport };
