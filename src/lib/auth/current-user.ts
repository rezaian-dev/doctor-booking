// 🔑 Server-only helpers shared by Server Actions — "who is calling?" via the Better Auth session.
import { getSessionUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connection";
import { User } from "@/lib/db/models/user";

// 👤 Current user id from the Better Auth session (null when signed out / banned)
export async function getCurrentUserId(): Promise<string | null> {
  const user = await getSessionUser();
  return user?.id ? String(user.id) : null;
}

// 👮 Same id, but only if the live DB role is admin — otherwise null
export async function requireAdminId(): Promise<string | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  await connectDB();
  const user = await User.findById(userId).select("role").lean<{ role: string }>();
  return user?.role === "admin" ? userId : null;
}
