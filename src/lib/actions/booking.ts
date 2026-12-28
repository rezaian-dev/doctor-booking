"use server";

// 🚀 Server Action — reserve a doctor's time slot. Replaces POST /api/doctors/:id/book.
//    Auth comes from the Better Auth session (never from the client payload).
import { revalidatePath, revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db/connection";
import { Doctor } from "@/lib/db/models/doctor";
import { Appointment } from "@/lib/db/models/appointment";
import { validate, BookingSchema } from "@/lib/validations/doctor";
import { getAuthUserDoc } from "@/lib/auth/session";
import type { ITimeSlot } from "@/lib/db/models/doctor";

export type BookingInput = {
  doctorId: string;
  date: string; // Jalali, e.g. "1404-12-13"
  time: string; // e.g. "11:00"
  forSelf: boolean;
  patientName?: string;
  patientPhone?: string;
};

export type BookingResult =
  | { ok: true; trackingCode: string; patientName: string; bookedForSelf: boolean }
  | { ok: false; error: string; status: number };

export async function bookAppointment(input: BookingInput): Promise<BookingResult> {
  // 🔐 Auth via the Better Auth session
  const user = await getAuthUserDoc();
  if (!user) return { ok: false, error: "لطفاً ابتدا وارد شوید", status: 401 };

  // ✅ Schema validation (same schema the old route used)
  const parsed = validate(BookingSchema, {
    date: input.date,
    time: input.time,
    forSelf: input.forSelf,
    patientName: input.patientName,
    patientPhone: input.patientPhone,
  });
  if (!parsed.success) {
    return { ok: false, error: "اطلاعات نامعتبر است", status: 400 };
  }

  const { date, time, forSelf, patientName, patientPhone } = parsed.data;
  const doctorId = input.doctorId;

  // 🧑‍⚕️ Self → trust the account. Other → require the entered name + phone.
  let visitorName: string;
  let visitorPhone: string;
  if (forSelf) {
    visitorName = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
    visitorPhone = String(user.phone ?? "");
  } else {
    if (!patientName?.trim() || !patientPhone?.trim())
      return { ok: false, error: "نام و شماره موبایل بیمار الزامی است", status: 400 };
    visitorName = patientName.trim();
    visitorPhone = patientPhone.trim();
  }

  await connectDB();

  // 🚫 One active appointment per day per user
  const sameDay = await Appointment.findOne({ userId: user._id, date, status: "active" });
  if (sameDay)
    return {
      ok: false,
      error: "شما برای این روز یک نوبت فعال دارید؛ امکان رزرو نوبت دوم در همان روز نیست",
      status: 409,
    };

  // 🔒 Atomically claim the slot (the time is in the filter → one racing request wins)
  const claimed = await Doctor.findOneAndUpdate(
    { _id: doctorId, schedule: { $elemMatch: { date, times: time } } },
    { $pull: { "schedule.$.times": time } },
    { returnDocument: "after" },
  );

  if (!claimed) {
    const doctorExists = await Doctor.exists({ _id: doctorId });
    return doctorExists
      ? { ok: false, error: "این نوبت یافت نشد یا قبلاً رزرو شده است", status: 409 }
      : { ok: false, error: "دکتر یافت نشد", status: 404 };
  }

  // 💾 Persist the appointment; on failure give the slot back
  let trackingCode: string;
  try {
    const appt = await Appointment.create({
      userId: user._id,
      doctorId,
      date,
      time,
      patientName: visitorName,
      patientPhone: visitorPhone,
      bookedForSelf: forSelf,
    });
    trackingCode = String(appt.trackingCode);
  } catch (err) {
    console.error("[booking] appointment create failed, rolling back slot:", err);
    await releaseSlot(doctorId, date, time);
    return { ok: false, error: "خطا در ثبت نوبت، لطفاً دوباره تلاش کنید", status: 500 };
  }

  // 🧹 Best-effort cleanup of an emptied date bucket
  const emptied = (claimed.schedule as unknown as ITimeSlot[]).find((s) => s.date === date);
  if (emptied && emptied.times.length === 0)
    await Doctor.updateOne({ _id: doctorId }, { $pull: { schedule: { date, times: { $size: 0 } } } });

  // 🔄 Refresh cached surfaces (home cards, /doctors, /appointments)
  revalidateTag("doctors", { expire: 0 });
  revalidatePath("/");
  revalidatePath("/doctors");
  revalidatePath("/appointments");

  return { ok: true, trackingCode, patientName: visitorName, bookedForSelf: forSelf };
}

// ♻️ Returns a claimed time to the doctor's schedule.
async function releaseSlot(doctorId: string, date: string, time: string): Promise<void> {
  const restored = await Doctor.updateOne(
    { _id: doctorId, "schedule.date": date },
    { $addToSet: { "schedule.$.times": time } },
  );
  if (restored.matchedCount === 0)
    await Doctor.updateOne({ _id: doctorId }, { $push: { schedule: { date, times: [time] } } });
}
