import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";

export const metadata: Metadata = {
  title: "DeckbuilderPRO — AI Pokémon TCG Deck Assistant",
  description:
    "Turn your Pokémon TCG collection into optimized, scenario-specific decks with AI-powered explanations."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
