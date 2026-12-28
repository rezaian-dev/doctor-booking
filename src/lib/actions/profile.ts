"use server";

// 👤 Server Actions for the signed-in user's profile + avatar. Replace the former
//    GET/PATCH /api/profile and POST/DELETE /api/profile/upload-avatar route handlers.
import { headers } from "next/headers";
import { writeFile, unlink, mkdir } from "fs/promises";
import { join } from "path";
import { existsSync } from "fs";
import { revalidatePath } from "next/cache";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/better-auth/auth";
import { getAuthUserDoc } from "@/lib/auth/session";
import { checkDuplicatesForUpdate } from "@/lib/utils/check-duplicates";
import { toPublicUser } from "@/lib/auth/public-user";
import type { UserProfile } from "@/types/patient";

const ALLOWED = ["firstName", "lastName", "email", "phone", "nationalCode", "birthDate", "gender", "city"] as const;
const AVATAR_DIR = join(process.cwd(), "public", "uploads", "avatars");
const MAX_AVATAR = 5 * 1024 * 1024;
const AVATAR_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

export type ProfileActionResult =
  | { ok: true }
  | { ok: false; error: string; field?: string | undefined; code?: "UNAUTHORIZED" };

// 📄 Read the profile for the form (null when signed out)
export async function getProfile(): Promise<UserProfile | null> {
  const user = await getAuthUserDoc();
  if (!user) return null;
  const pub = toPublicUser(user) as Record<string, unknown>;
  return {
    firstName: String(pub.firstName ?? ""),
    lastName: String(pub.lastName ?? ""),
    phone: String(pub.phone ?? ""),
    email: String(pub.email ?? ""),
    nationalCode: String(pub.nationalCode ?? ""),
    birthDate: String(pub.birthDate ?? ""),
    gender: (pub.gender as UserProfile["gender"]) ?? "",
    city: String(pub.city ?? ""),
    imageUrl: String(pub.avatar ?? ""),
  };
}

export type ProfileUpdateInput = Partial<Record<(typeof ALLOWED)[number], string | undefined>> & {
  password?: string | undefined;
  currentPassword?: string | undefined;
};

// ✏️ Update profile fields (and optionally the password through Better Auth)
export async function updateProfile(body: ProfileUpdateInput): Promise<ProfileActionResult> {
  const user = await getAuthUserDoc();
  if (!user) return { ok: false, error: "نشست منقضی شده است", code: "UNAUTHORIZED" };

  try {
    const phoneChanged = body.phone && body.phone !== user.phone;
    const emailChanged = body.email && body.email !== user.email;

    if (phoneChanged || emailChanged) {
      const dup = await checkDuplicatesForUpdate(
        user._id.toString(),
        phoneChanged ? body.phone : undefined,
        emailChanged ? body.email : undefined,
      );
      if (dup.exists) return { ok: false, error: dup.message ?? "تکراری است", field: dup.field };
    }

    const updates: Record<string, unknown> = {};
    ALLOWED.forEach((f) => {
      if (f in body) updates[f] = body[f] || undefined;
    });

    // 🔐 Password lives in Better Auth's credential account → verify the current one and change it there
    if (body.password?.trim()) {
      if (!body.currentPassword?.trim())
        return { ok: false, error: "برای تغییر رمز، رمز فعلی را وارد کنید", field: "currentPassword" };
      try {
        await auth.api.changePassword({
          headers: await headers(),
          body: {
            currentPassword: body.currentPassword.trim(),
            newPassword: body.password.trim(),
            revokeOtherSessions: true,
          },
        });
      } catch (err) {
        if (err instanceof APIError)
          return { ok: false, error: "رمز فعلی نادرست است", field: "currentPassword" };
        throw err;
      }
    }

    Object.assign(user, updates);
    await user.save();
    revalidatePath("/profile");
    return { ok: true };
  } catch (error: unknown) {
    const mongoErr = error as { code?: number; keyPattern?: Record<string, unknown>; name?: string };
    if (mongoErr.code === 11000) {
      const field = mongoErr.keyPattern?.email ? "email" : "phone";
      return {
        ok: false,
        error: field === "email" ? "این ایمیل قبلاً ثبت شده است." : "این شمارهٔ موبایل قبلاً ثبت شده است.",
        field,
      };
    }
    if (mongoErr.name === "ValidationError") return { ok: false, error: "داده نامعتبر" };
    return { ok: false, error: "خطای سرور" };
  }
}

async function deleteAvatarFile(path?: string) {
  if (!path) return;
  try {
    const full = join(process.cwd(), "public", path);
    if (existsSync(full)) await unlink(full);
  } catch {
    /* best effort */
  }
}

// 🖼️ Upload a new avatar (FormData field: "avatar") → returns its public URL
export async function uploadAvatar(
  formData: FormData,
): Promise<{ ok: true; avatar: string } | { ok: false; error: string; code?: "UNAUTHORIZED" }> {
  const user = await getAuthUserDoc();
  if (!user) return { ok: false, error: "نشست منقضی شده است", code: "UNAUTHORIZED" };

  const file = formData.get("avatar") as File | null;
  if (!file || file.size === 0) return { ok: false, error: "فایلی ارسال نشد" };
  if (file.size > MAX_AVATAR) return { ok: false, error: "حجم فایل بیش از ۵MB" };
  if (!AVATAR_TYPES.includes(file.type)) return { ok: false, error: "فقط JPEG, PNG, WebP" };

  try {
    if (!existsSync(AVATAR_DIR)) await mkdir(AVATAR_DIR, { recursive: true });
    const filename = `${Date.now()}-${file.name.replace(/\s+/g, "-")}`;
    await writeFile(join(AVATAR_DIR, filename), Buffer.from(await file.arrayBuffer()));
    const url = `/uploads/avatars/${filename}`;

    await deleteAvatarFile(user.avatar);
    user.avatar = url;
    await user.save();
    return { ok: true, avatar: url };
  } catch {
    return { ok: false, error: "آپلود ناموفق" };
  }
}

// 🗑️ Remove the current avatar
export async function deleteAvatar(): Promise<ProfileActionResult> {
  const user = await getAuthUserDoc();
  if (!user) return { ok: false, error: "نشست منقضی شده است", code: "UNAUTHORIZED" };
  try {
    await deleteAvatarFile(user.avatar);
    user.avatar = "";
    await user.save();
    return { ok: true };
  } catch {
    return { ok: false, error: "حذف ناموفق" };
  }
}
