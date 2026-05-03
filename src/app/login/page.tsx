"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const json = await res.json();
    setBusy(false);
    if (!json.ok) {
      setError(json.error ?? "Login failed");
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main>
      <Header />
      <div className="max-w-md mx-auto px-6 py-16">
        <h1 className="text-2xl font-semibold mb-6">Log in</h1>
        <form onSubmit={submit} className="space-y-4 card-panel">
          <div>
            <label className="text-sm text-white/70">Email</label>
            <input
              type="email"
              required
              autoFocus
              className="input mt-1"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm text-white/70">Password</label>
            <input
              type="password"
              required
              className="input mt-1"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? "Logging in…" : "Log in"}
          </button>
          <div className="text-sm text-white/60 text-center space-y-1">
            <p>
              No account?{" "}
              <Link href="/register" className="text-brand-500 hover:underline">
                Register
              </Link>
            </p>
            <p>
              <Link href="/forgot-password" className="text-white/50 hover:text-brand-500 hover:underline">
                Forgot password?
              </Link>
            </p>
          </div>
        </form>
      </div>
    </main>
  );
}
