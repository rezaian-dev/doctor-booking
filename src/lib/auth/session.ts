// 🔐 Server-only session helpers (Better Auth). Every read goes through `auth.api.getSession`,
//    which validates the session cookie against the database — no JWTs anymore.
import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/better-auth/auth";
import { connectDB } from "@/lib/db/connection";
import { User } from "@/lib/db/models/user";

// 🪪 Validated session + user, or null (signed out or banned)
export async function getSessionUser() {
  const result = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  if (!result?.user || result.user.banned) return null;
  return result.user;
}

// 📦 Plain, serializable user for SSR/client (same shape the app already uses)
export async function getAuthUser() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return null;

  await connectDB();
  const user = await User.findById(sessionUser.id).select("-password").lean();
  if (!user || user.isBanned) return null;

  return {
    _id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    createdAt: user.createdAt?.toISOString(),
    updatedAt: user.updatedAt?.toISOString(),
  };
}

// 📄 Full Mongoose document for API routes (password never selected)
export async function getAuthUserDoc() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return null;

  await connectDB();
  const user = await User.findById(sessionUser.id).select("-password");
  if (!user || user.isBanned) return null;

  return user;
}
