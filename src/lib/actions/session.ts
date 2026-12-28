"use server";

// 🧭 Header / client-state payload: the signed-in user's public fields + unread message count.
//    Replaces the former GET /api/auth/me and GET /api/user/me routes; the client calls this
//    Server Action through SWR. Per-visitor data, never cached.
import { getAuthUser } from "@/lib/auth/session";
import { getUnreadCount } from "@/lib/actions/message";

export type SessionSummary = {
  user: { id: string; firstName: string; lastName: string; phone: string | null; avatar: string | null } | null;
  unreadCount: number;
};

export async function getSessionSummary(): Promise<SessionSummary> {
  const user = await getAuthUser();
  if (!user) return { user: null, unreadCount: 0 };

  const unreadCount = await getUnreadCount();
  return {
    user: {
      id: user._id,
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      phone: user.phone ?? null,
      avatar: user.avatar || null,
    },
    unreadCount,
  };
}
