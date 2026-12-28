// 🔐 Centralized admin authentication — single source of truth for the admin module.
// Wrapped in React `cache()` so layout + page share ONE DB read per request (no duplication).
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connection";
import { User } from "@/lib/db/models/user";

// 👤 Public shape of the authenticated admin (plain, serializable)
export interface AdminUser {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatar: string;
  role: string;
}

// 🔍 Read the current admin from the Better Auth session. Returns null when signed out,
//    banned, or not an admin. `cache()` dedupes this across the request tree.
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return null;

  await connectDB();

  const user = await User.findById(sessionUser.id)
    .select("firstName lastName email avatar role isBanned")
    .lean<{
      _id: unknown;
      firstName: string;
      lastName: string;
      email: string;
      avatar?: string;
      role: string;
      isBanned?: boolean;
    }>();

  if (!user || user.isBanned || user.role !== "admin") return null;

  return {
    _id: String(user._id),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    avatar: user.avatar ?? "",
    role: user.role,
  };
});

// 🛡️ Guard helper — redirects to login when not an admin. Use at module boundaries.
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) redirect("/auth/login");
  return admin;
}
