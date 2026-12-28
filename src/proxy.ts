import { NextResponse }                 from "next/server";
import type { NextRequest }             from "next/server";
import { getSessionCookie }             from "better-auth/cookies";
import { setSessionHintCookie,
         clearSessionHintCookie }       from "@/lib/auth/cookies";
import { SESSION_HINT_COOKIE }          from "@/lib/auth/session-hint";

// 🌐 Edge-safe proxy (Next.js 16, replaces middleware). Optimistic checks only: it reads the
//    Better Auth session cookie's presence (no DB). Live session validation, role and ban checks
//    happen in the Node layer (admin layout, route handlers) via auth.api.getSession.

/* ── Helpers ─────────────────────────────────────────────────────────────── */

const goTo = (req: NextRequest, path: string) =>
  NextResponse.redirect(new URL(path, req.url));

/* ── Proxy ───────────────────────────────────────────────────────────────── */
// ✅ Next.js 16: fn must be named "proxy"

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSessionCookie = Boolean(getSessionCookie(req));

  // ✅ Ban page must stay reachable
  if (pathname === "/auth/banned") return NextResponse.next();

  // 🔒 Admin + profile pages need a session cookie; admin role is verified in the admin layout
  if (pathname.startsWith("/admin") || pathname.startsWith("/profile")) {
    if (!hasSessionCookie) return goTo(req, "/auth/login");
  }

  // 🪪 Keep the client-readable session hint in sync each navigation (no flash, no extra verify):
  //    cookie but no hint → backfill • no cookie but stale hint → clear (self-heal)
  const hasHint = Boolean(req.cookies.get(SESSION_HINT_COOKIE)?.value);
  if (hasSessionCookie === hasHint) return NextResponse.next();

  const res = NextResponse.next();
  if (hasSessionCookie) setSessionHintCookie(res);
  else                  clearSessionHintCookie(res);
  return res;
}

/* ── Matcher ─────────────────────────────────────────────────────────────── */
// 🧱 Skip static files, images & favicon

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
