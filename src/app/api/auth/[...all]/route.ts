// 🔐 Better Auth HTTP handler (App Router catch-all, per official Next.js integration).
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/better-auth/auth";

export const { GET, POST } = toNextJsHandler(auth);
