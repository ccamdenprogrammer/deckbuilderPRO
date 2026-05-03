"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPw) {
      setError("Passwords don't match.");
      return;
    }
    if (!token) {
      setError("Reset link is missing the token. Request a new one.");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/auth/password-reset/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password })
    });
    const json = await res.json();
    setBusy(false);
    if (!json.ok) {
      setError(json.error ?? "Reset failed.");
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  if (!token) {
    return (
      <div className="card-panel">
        <p className="text-white/80">This reset link is missing the token.</p>
        <Link href="/forgot-password" className="text-brand-500 hover:underline">
          Request a new one
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 card-panel">
      <div>
        <label className="text-sm text-white/70">New password</label>
        <input
          type="password"
          required
          minLength={8}
          autoFocus
          className="input mt-1"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="text-xs text-white/40 mt-1">Minimum 8 characters.</p>
      </div>
      <div>
        <label className="text-sm text-white/70">Confirm new password</label>
        <input
          type="password"
          required
          minLength={8}
          className="input mt-1"
          value={confirmPw}
          onChange={(e) => setConfirmPw(e.target.value)}
        />
      </div>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? "Resetting…" : "Set new password"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main>
      <Header />
      <div className="max-w-md mx-auto px-6 py-16">
        <h1 className="text-2xl font-semibold mb-6">Reset your password</h1>
        <Suspense fallback={<div className="card-panel text-white/60">Loading…</div>}>
          <ResetForm />
        </Suspense>
      </div>
    </main>
  );
}
