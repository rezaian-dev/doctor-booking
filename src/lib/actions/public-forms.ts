"use server";

// 📬 Public form Server Actions: contact + newsletter. Replace POST /api/contact and /api/newsletter.
import { connectDB } from "@/lib/db/connection";
import { ContactMessage } from "@/lib/db/models/contact-message";
import { NewsletterSubscriber } from "@/lib/db/models/newsletter-subscriber";
import { contactSchema } from "@/lib/validations/contact";
import { newsletterSchema } from "@/lib/validations/newsletter";

export type FormResult = { ok: true } | { ok: false; error: string };

// ✉️ Save a contact-us message
export async function submitContactAction(input: unknown): Promise<FormResult> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "اطلاعات نادرست است" };
  try {
    await connectDB();
    // Drop empty email so the create() call stays type-safe
    const { email, ...rest } = parsed.data;
    await ContactMessage.create({ ...rest, ...(email ? { email } : {}) });
    return { ok: true };
  } catch {
    return { ok: false, error: "خطای سرور" };
  }
}

export type NewsletterResult =
  | { ok: true; code: "SUBSCRIBED" | "ALREADY_SUBSCRIBED"; message: string }
  | { ok: false; error: string };

// 📧 Subscribe an email to the newsletter (duplicates are reported, not errors)
export async function subscribeNewsletterAction(email: string): Promise<NewsletterResult> {
  const parsed = newsletterSchema.safeParse({ email });
  if (!parsed.success) return { ok: false, error: "آدرس ایمیل نامعتبر است" };
  try {
    await connectDB();
    const existing = await NewsletterSubscriber.findOne({ email: parsed.data.email }).lean();
    if (existing)
      return { ok: true, code: "ALREADY_SUBSCRIBED", message: "این ایمیل قبلاً ثبت شده است" };
    await NewsletterSubscriber.create({ email: parsed.data.email });
    return { ok: true, code: "SUBSCRIBED", message: "ایمیل شما با موفقیت ثبت شد" };
  } catch {
    return { ok: false, error: "خطای سرور" };
  }
}
