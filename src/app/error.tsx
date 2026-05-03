"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="max-w-xl mx-auto px-6 py-20">
      <h1 className="text-3xl font-bold">Something went wrong.</h1>
      <p className="text-white/60 mt-2">
        We hit an unexpected error. The team has been logged.
      </p>
      {error.digest && (
        <p className="text-xs text-white/40 mt-2 font-mono">
          Reference: {error.digest}
        </p>
      )}
      <div className="mt-8 flex gap-2">
        <button onClick={() => reset()} className="btn-primary">
          Try again
        </button>
        <Link href="/" className="btn-secondary">
          Home
        </Link>
      </div>
    </main>
  );
}
