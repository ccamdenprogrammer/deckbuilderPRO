// CSRF protection: reject any state-changing API request whose Origin (or
// Referer) doesn't match the request Host.
//
// We only enforce this for /api/** with non-safe methods. GETs and same-origin
// browser navigations are unaffected. Tools like curl that don't send an
// Origin header are also let through — they don't carry session cookies for a
// browser-based CSRF attack and forcing the header would break legitimate
// scripted access. The check is *relaxed* by design; the goal is to stop the
// classic browser-form CSRF, not to be a complete request-authentication
// system. Real auth still happens via session cookies in the route.

import { NextRequest, NextResponse } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function originHost(originOrReferer: string | null): string | null {
  if (!originOrReferer) return null;
  try {
    return new URL(originOrReferer).host;
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  if (!req.nextUrl.pathname.startsWith("/api/")) return NextResponse.next();
  if (SAFE_METHODS.has(req.method)) return NextResponse.next();

  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");

  // No Origin and no Referer: assume non-browser caller (curl, server-side).
  if (!origin && !referer) return NextResponse.next();

  const originHostName = originHost(origin) ?? originHost(referer);
  if (!originHostName) {
    return NextResponse.json(
      { ok: false, error: "Bad Origin/Referer" },
      { status: 403 }
    );
  }

  if (originHostName !== host) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not allowed" },
      { status: 403 }
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"]
};
