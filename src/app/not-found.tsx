import Link from "next/link";
import Header from "@/components/Header";

export default function NotFound() {
  return (
    <main>
      <Header />
      <div className="max-w-xl mx-auto px-6 py-20">
        <h1 className="text-3xl font-bold">Page not found</h1>
        <p className="text-white/60 mt-2">
          The page you tried to reach doesn't exist or you don't have access.
        </p>
        <div className="mt-8 flex gap-2">
          <Link href="/" className="btn-primary">
            Home
          </Link>
          <Link href="/dashboard" className="btn-secondary">
            Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
