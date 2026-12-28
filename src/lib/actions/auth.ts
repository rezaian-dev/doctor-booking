"use server";

// 🔎 Pre-registration check: is this phone number still free? Runs before any account is created,
//    so a taken number is reported without creating an account or sending an OTP.
import { connectDB } from "@/lib/db/connection";
import { User } from "@/lib/db/models/user";

export async function isPhoneAvailable(phone: string): Promise<boolean> {
  const normalized = phone.trim();
  if (!/^09\d{9}$/.test(normalized)) return false;
  await connectDB();
  return !(await User.exists({ phone: normalized }));
}
