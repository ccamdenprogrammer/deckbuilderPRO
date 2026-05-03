"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

interface Me {
  id: string;
  email: string;
  plan: "free" | "premium";
}

export default function Header() {
  const [me, setMe] = useState<Me | null>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((j) => setMe(j.data));
  }, [pathname]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMe(null);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="border-b border-white/10 bg-black/30 backdrop-blur sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
        <Link href={me ? "/dashboard" : "/"} className="font-bold text-lg tracking-tight">
          <span className="text-brand-500">Deckbuilder</span>PRO
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          {me ? (
            <>
              <Link href="/collection" className="hover:text-brand-500">
                Collection
              </Link>
              <Link href="/decks" className="hover:text-brand-500">
                Decks
              </Link>
              <Link href="/generate" className="hover:text-brand-500">
                Generate
              </Link>
              <span className="text-white/50 hidden md:inline">{me.email}</span>
              <span
                className={`badge ${
                  me.plan === "premium"
                    ? "bg-brand-500/20 text-brand-100"
                    : "bg-white/10 text-white/70"
                }`}
              >
                {me.plan}
              </span>
              <button onClick={logout} className="btn-secondary text-sm py-1 px-3">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="hover:text-brand-500">
                Log in
              </Link>
              <Link href="/register" className="btn-primary text-sm py-1.5 px-3">
                Get started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
