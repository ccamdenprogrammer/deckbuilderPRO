"use client";

import { useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    await fetch("/api/auth/password-reset/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email })
    });
    setBusy(false);
    setSubmitted(true);
  }

  return (
    <main>
      <Header />
      <div className="max-w-md mx-auto px-6 py-16">
        <h1 className="text-2xl font-semibold mb-2">Forgot your password?</h1>
        <p className="text-sm text-white/60 mb-6">
          Enter your email and we'll send a reset link if an account exists. The link expires in
          30 minutes.
        </p>

        {submitted ? (
          <div className="card-panel">
            <p className="text-white/80">
              If an account exists for <strong>{email}</strong>, a reset link has been sent. Check
              your inbox (and spam folder).
            </p>
            <p className="text-xs text-white/50 mt-3">
              In dev mode the link is printed to the server console — check the terminal running
              <code className="mx-1 px-1 bg-white/10 rounded">npm run dev</code>.
            </p>
            <Link href="/login" className="btn-secondary mt-5 inline-flex">
              Back to login
            </Link>
          </div>
        ) : (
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
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? "Sending…" : "Send reset link"}
            </button>
            <p className="text-sm text-white/60 text-center">
              <Link href="/login" className="text-brand-500 hover:underline">
                Back to login
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
