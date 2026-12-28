"use client";

// 🪪 Signed-in summary (user + unread count) via the getSessionSummary Server Action.
import { getSessionSummary, type SessionSummary } from "@/lib/actions/session";
import { SESSION_SUMMARY_KEY } from "@/lib/auth/session-hint";
import { useActionCache, invalidateActionCache } from "@/lib/client/action-cache";

export function useSessionSummary(enabled = true) {
  return useActionCache<SessionSummary>(enabled ? SESSION_SUMMARY_KEY : null, getSessionSummary);
}

// 🔁 Call after login / logout / profile change so every mounted header & guard re-reads.
export function invalidateSessionSummary(): void {
  invalidateActionCache(SESSION_SUMMARY_KEY, { clear: true });
}
