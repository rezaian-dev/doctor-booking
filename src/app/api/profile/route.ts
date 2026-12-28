import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { APIError } from 'better-auth/api';
import { auth } from '@/lib/better-auth/auth';
import { getAuthUserDoc } from '@/lib/auth/session';
import { checkDuplicatesForUpdate } from '@/lib/utils/check-duplicates';
import { toPublicUser } from '@/lib/auth/public-user';

const ALLOWED = ['firstName', 'lastName', 'email', 'phone', 'nationalCode', 'birthDate', 'gender', 'city'] as const;

// 📄 Fetch user profile
export async function GET() {
  try {

    const user = await getAuthUserDoc();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 🔐 Exclude the password explicitly; PATCH can add it after the query.
    return NextResponse.json({ success: true, user: toPublicUser(user) });
  } catch {
    return NextResponse.json({ error: 'خطای سرور' }, { status: 500 });
  }
}

// ✏️ Update user profile
export async function PATCH(req: NextRequest) {
  try {

    const user = await getAuthUserDoc();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();

    // 🔍 Check for duplicate phone/email
    const phoneChanged = body.phone && body.phone !== user.phone;
    const emailChanged = body.email && body.email !== user.email;

    if (phoneChanged || emailChanged) {
      const dup = await checkDuplicatesForUpdate(
        user._id.toString(),
        phoneChanged ? body.phone : undefined,
        emailChanged ? body.email : undefined
      );
      if (dup.exists) {
        return NextResponse.json(
          { error: dup.message, field: dup.field },
          { status: 409 }
        );
      }
    }

    // 📝 Build update object
    const updates: Record<string, unknown> = {};
    ALLOWED.forEach(f => {
      if (f in body) updates[f] = body[f] || undefined;
    });
    // 🔐 Password lives in Better Auth's credential account → change it through Better Auth
    //    (it verifies the current password and revokes other sessions).
    if (body.password?.trim()) {
      if (!body.currentPassword?.trim()) {
        return NextResponse.json({ error: 'برای تغییر رمز، رمز فعلی را وارد کنید' }, { status: 400 });
      }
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
        if (err instanceof APIError) {
          return NextResponse.json({ error: 'رمز فعلی نادرست است', field: 'currentPassword' }, { status: 400 });
        }
        throw err;
      }
    }

    // 💾 Save changes
    Object.assign(user, updates);
    await user.save();

    // 🔐 Exclude the password explicitly; PATCH can add it after the query.
    return NextResponse.json({ success: true, user: toPublicUser(user) });
  } catch (error: unknown) {
    // 🔑 Narrow MongoDB error shape for safe property access
    const mongoErr = error as { code?: number; keyPattern?: Record<string, unknown>; name?: string };

    // 🚫 Duplicate key error
    if (mongoErr.code === 11000) {
      const field = mongoErr.keyPattern?.email ? 'email' : 'phone';
      return NextResponse.json(
        {error: field === 'email' ? 'این ایمیل قبلاً ثبت شده است.' : 'این شمارهٔ موبایل قبلاً ثبت شده است.',field },
        { status: 409 }
      );
    }

    // ❌ Validation error
    if (mongoErr.name === 'ValidationError') {
      return NextResponse.json({ error: 'داده نامعتبر' }, { status: 400 });
    }

    return NextResponse.json({ error: 'خطای سرور' }, { status: 500 });
  }
}
