"use client";

// 🛡️ Soft guard for /auth/*: replaces the old proxy redirect that hard-reloaded the page.
//    router.replace() keeps it a smooth soft nav. Confirms auth via the session summary (not the
//    bare hint cookie) so a stale hint can't trap a real guest on the login page. 🧠✨

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { readSessionHint } from "@/lib/auth/session-hint";
import { useMounted } from "@/hooks/use-mounted";
import { useSessionSummary } from "@/hooks/use-session-summary";

// 🔁 Same cache key the header uses → the request is shared, so this adds no extra network.

// 🚫 Never bounce users off the ban notice — anyone must be able to read it.
const EXEMPT = new Set<string>(["/auth/banned"]);

export function RedirectIfAuthenticated({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // 🖥️→💻 SSR-safe: false on server + first client render, so we DON'T read the hint during
  //    hydration → server and client markup match (no hydration mismatch). 🧠
  const mounted = useMounted();
  const exempt = EXEMPT.has(pathname);

  // 👁️ Only after hydration AND only when the hint says "maybe logged in" → fetch;
  //    guests (and the ban page) skip the network entirely.
  const hinted = mounted && readSessionHint() && !exempt;
  const { data } = useSessionSummary(hinted);

  const isAuthed = Boolean(data?.user) && !exempt;

  // 🏠 Confirmed logged-in → soft redirect home (no full reload).
  useEffect(() => {
    if (isAuthed) router.replace("/");
  }, [isAuthed, router]);

  // ⏳ While a hinted session is being confirmed, hold back the form so a logged-in user
  //    never sees a flash of the login page before the redirect lands.
  if (hinted && data === undefined) return null;
  if (isAuthed) return null;

  return <>{children}</>;
}
