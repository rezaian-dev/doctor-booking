// 🔐 Better Auth server instance for doctor-booking (official setup: betterAuth + mongodbAdapter).
//    • Users live in the existing `users` collection (same documents the Mongoose User model reads),
//      so Better Auth field names are mapped onto the app's field names via `schema.*.fields`.
//    • Login: phone + password (phone-number plugin). Sign-up: email/password, then the phone is
//      attached and verified with an SMS OTP while the session is active.
//    Docs: https://www.better-auth.com/docs (email-password, phone-number, admin, next-js)
import "server-only";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { admin, phoneNumber } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { getAuthMongo } from "./mongo";
import { sendOTP } from "@/lib/sms/provider";

const { client, db } = getAuthMongo();

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: mongodbAdapter(db, { client }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },

  // 🗂️ Collection names (snake_case) — set on each core model
  session: { modelName: "sessions" },
  account: { modelName: "accounts" },
  verification: { modelName: "verifications" },

  user: {
    modelName: "users", // 🗂️ same collection the Mongoose User model reads
    // 🧭 Core field mapping onto the existing User model (src/lib/db/models/user.ts)
    fields: { image: "avatar" },
    additionalFields: {
      firstName: { type: "string", required: false, defaultValue: "" },
      lastName: { type: "string", required: false, defaultValue: "" },
      city: { type: "string", required: false, defaultValue: "" },
      nationalCode: { type: "string", required: false, defaultValue: "" },
      birthDate: { type: "string", required: false, defaultValue: "" },
      gender: { type: "string", required: false, defaultValue: "" },
    },
  },

  plugins: [
    phoneNumber({
      // 🧭 Field mapping onto the existing User model: phone-number plugin → `phone`, `phoneVerified`
      schema: { user: { fields: { phoneNumber: "phone", phoneNumberVerified: "phoneVerified" } } },
      otpLength: 5, // 🔢 same length as the previous OTP flow
      expiresIn: 300, // ⏱️ 5 minutes
      allowedAttempts: 3,
      requireVerification: true, // 🚪 phone+password login is refused until the phone is verified
      sendOTP: async ({ phoneNumber, code }) => {
        const ok = await sendOTP(phoneNumber, code);
        if (!ok) throw new Error("SMS delivery failed");
      },
    }),
    // 🧭 admin plugin: `banned` is stored as the existing `isBanned` flag
    admin({ schema: { user: { fields: { banned: "isBanned" } } } }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
