// 🛡️ Admin guard for /api/admin/* handlers (Route Handlers). proxy.ts only protects /admin pages,
//    so every admin API mutation must verify the Better Auth session itself.
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connection";
import { User } from "@/lib/db/models/user";

// ✅ null → caller is an admin; otherwise a ready-to-return 401/403 response.
export async function requireApiAdmin(): Promise<NextResponse | null> {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // 👮 Confirm the live role from the DB (session data alone is not trusted for writes)
  await connectDB();
  const user = await User.findById(sessionUser.id).select("role isBanned").lean<{ role: string; isBanned?: boolean }>();
  if (!user || user.isBanned) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  return null; // 🟢 authorized
}
