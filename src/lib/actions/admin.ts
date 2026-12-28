"use server";

// 🛡️ Admin Server Actions. Each call re-checks the live admin role on the server (never trusts
//    the client). Replaces the former /api/admin/* mutation routes + /api/articles/cover + /api/admin/upload.
import { revalidatePath, revalidateTag } from "next/cache";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { existsSync } from "fs";
import { nanoid } from "nanoid";
import { connectDB } from "@/lib/db/connection";
import { Doctor } from "@/lib/db/models/doctor";
import { Article } from "@/lib/db/models/article";
import { User } from "@/lib/db/models/user";
import { ContactMessage } from "@/lib/db/models/contact-message";
import { requireAdminId } from "@/lib/auth/current-user";
import { reviewStatusSchema, userRoleSchema } from "@/lib/validations/admin";

export type AdminResult = { ok: true } | { ok: false; error: string };

const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const UPLOAD_FOLDERS = new Set(["doctors", "articles", "uploads"]);
const DENIED: AdminResult = { ok: false, error: "دسترسی مدیر لازم است" };

function revalidateDoctors() {
  revalidateTag("doctors", { expire: 0 });
  revalidatePath("/");
  revalidatePath("/doctors");
}

function revalidateArticle(slug?: string) {
  revalidateTag("articles", { expire: 0 });
  revalidatePath("/");
  revalidatePath("/articles");
  revalidatePath("/admin/articles");
  if (slug) revalidatePath(`/articles/${slug}`);
}

/* 🩺 Doctors ─────────────────────────────────────────────────────────── */
export async function deleteDoctorAction(id: string): Promise<AdminResult> {
  if (!(await requireAdminId())) return DENIED;
  await connectDB();
  const doctor = await Doctor.findByIdAndDelete(id);
  if (!doctor) return { ok: false, error: "یافت نشد" };
  revalidateDoctors();
  return { ok: true };
}

/* 📰 Articles ────────────────────────────────────────────────────────── */
export async function deleteArticleAction(id: string): Promise<AdminResult> {
  if (!(await requireAdminId())) return DENIED;
  await connectDB();
  const article = await Article.findByIdAndDelete(id);
  if (!article) return { ok: false, error: "مقاله یافت نشد" };
  revalidateArticle(article.slug);
  return { ok: true };
}

/* 👥 Users ───────────────────────────────────────────────────────────── */
export async function deleteUserAction(id: string): Promise<AdminResult> {
  if (!(await requireAdminId())) return DENIED;
  await connectDB();
  const deleted = await User.findByIdAndDelete(id).lean();
  if (!deleted) return { ok: false, error: "کاربر یافت نشد" };
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function setUserRoleAction(id: string, role: string): Promise<AdminResult> {
  if (!(await requireAdminId())) return DENIED;
  const parsed = userRoleSchema.safeParse({ role });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "نقش نامعتبر است" };
  await connectDB();
  const user = await User.findByIdAndUpdate(id, { $set: { role: parsed.data.role } }, { returnDocument: "after" });
  if (!user) return { ok: false, error: "کاربر یافت نشد" };
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function toggleUserBanAction(id: string): Promise<AdminResult> {
  if (!(await requireAdminId())) return DENIED;
  await connectDB();
  const user = await User.findById(id).select("isBanned").lean<{ isBanned: boolean }>();
  if (!user) return { ok: false, error: "یافت نشد" };
  await User.findByIdAndUpdate(id, { $set: { isBanned: !user.isBanned } });
  revalidatePath("/admin/users");
  return { ok: true };
}

/* ⭐ Reviews ─────────────────────────────────────────────────────────── */
export async function moderateReviewAction(
  doctorId: string,
  reviewId: string,
  action: "approve" | "reject" | "delete",
): Promise<AdminResult> {
  if (!(await requireAdminId())) return DENIED;
  await connectDB();

  if (action === "delete") {
    const doc = await Doctor.findByIdAndUpdate(doctorId, { $pull: { reviews: { _id: reviewId } } }, { returnDocument: "after" }).lean();
    if (!doc) return { ok: false, error: "دکتر یافت نشد" };
  } else {
    const parsed = reviewStatusSchema.safeParse({ status: action === "approve" ? "approved" : "rejected" });
    if (!parsed.success) return { ok: false, error: "داده نامعتبر است" };
    const doc = await Doctor.findOneAndUpdate(
      { _id: doctorId, "reviews._id": reviewId },
      { $set: { "reviews.$.status": parsed.data.status } },
      { returnDocument: "after" },
    ).lean();
    if (!doc) return { ok: false, error: "دکتر یا نظر مورد نظر یافت نشد" };
  }

  revalidateDoctors();
  revalidatePath("/admin/reviews");
  return { ok: true };
}

/* ✉️ Contact messages ────────────────────────────────────────────────── */
export async function setContactMessageStatusAction(
  id: string,
  status: "new" | "seen" | "replied",
): Promise<AdminResult> {
  if (!(await requireAdminId())) return DENIED;
  await connectDB();
  await ContactMessage.findByIdAndUpdate(id, { status });
  revalidatePath("/admin/contact-messages");
  return { ok: true };
}

/* 📤 Uploads ─────────────────────────────────────────────────────────── */
async function saveImage(
  file: File | null,
  folder: string,
  filename: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!file || file.size === 0) return { ok: false, error: "فایلی ارسال نشد" };
  if (file.size > MAX_IMAGE) return { ok: false, error: "حجم فایل بیش از ۵MB است" };
  if (!IMAGE_TYPES.includes(file.type)) return { ok: false, error: "فقط JPEG, PNG, WebP مجاز است" };
  const dir = join(process.cwd(), "public", "uploads", folder);
  if (!existsSync(dir)) await mkdir(dir, { recursive: true });
  await writeFile(join(dir, filename), Buffer.from(await file.arrayBuffer()));
  return { ok: true, url: `/uploads/${folder}/${filename}` };
}

// 🩺 Doctor photo (FormData: file, folder)
export async function uploadAdminImageAction(
  formData: FormData,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!(await requireAdminId())) return { ok: false, error: "دسترسی مدیر لازم است" };
  const file = formData.get("file") as File | null;
  const folderRaw = String(formData.get("folder") || "uploads");
  const folder = UPLOAD_FOLDERS.has(folderRaw) ? folderRaw : "uploads";
  const ext = (file?.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  try {
    return await saveImage(file, folder, `${nanoid()}.${ext || "jpg"}`);
  } catch (err) {
    console.error("[upload]", err);
    return { ok: false, error: "آپلود ناموفق بود" };
  }
}

// 📰 Article cover / in-content image (FormData: cover)
export async function uploadArticleImageAction(
  formData: FormData,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (!(await requireAdminId())) return { ok: false, error: "دسترسی مدیر لازم است" };
  const file = formData.get("cover") as File | null;
  const ext = file?.name.split(".").pop() ?? "jpg";
  try {
    return await saveImage(file, "articles", `${Date.now()}.${ext}`);
  } catch {
    return { ok: false, error: "آپلود ناموفق" };
  }
}
