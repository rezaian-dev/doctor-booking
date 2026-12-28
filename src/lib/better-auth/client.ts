// 🖥️ Better Auth browser client (official React setup). Same origin → no baseURL needed.
//    `inferAdditionalFields` types the extra user fields (firstName, lastName, …) from the server config.
import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields, phoneNumberClient, adminClient } from "better-auth/client/plugins";
import type { auth } from "@/lib/better-auth/auth";

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<typeof auth>(), phoneNumberClient(), adminClient()],
});

// 🧾 Persian messages for Better Auth error codes shown in the auth forms
export function authErrorMessage(error: { code?: string | undefined; message?: string | undefined } | null | undefined): string {
  switch (error?.code) {
    case "INVALID_PHONE_NUMBER_OR_PASSWORD":
    case "INVALID_EMAIL_OR_PASSWORD":
      return "شماره یا رمز نادرست";
    case "BANNED_USER":
      return "حساب کاربری شما مسدود شده است. برای اطلاعات بیشتر با پشتیبانی تماس بگیرید.";
    case "INVALID_OTP":
      return "کد تأیید نادرست است";
    case "OTP_EXPIRED":
      return "کد تأیید منقضی شده است. کد جدید بگیرید.";
    case "TOO_MANY_ATTEMPTS":
      return "تلاش‌های بیش از حد مجاز. کد جدید بگیرید.";
    case "PHONE_NUMBER_EXIST":
      return "این شماره قبلاً ثبت شده است";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "این ایمیل قبلاً ثبت شده است";
    default:
      return error?.message || "خطا در ارتباط با سرور";
  }
}
