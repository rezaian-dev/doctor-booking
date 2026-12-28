import { NextResponse } from 'next/server';
import { SESSION_HINT_COOKIE } from '@/lib/auth/session-hint';

// 🪪 Non-httpOnly "session present" hint — readable by the client header to render login-vs-
//    skeleton with zero flash. Carries no identity; the real session lives in Better Auth's
//    httpOnly cookie. Set/cleared by proxy.ts so it always mirrors the session cookie. 👁️
export const setSessionHintCookie = (res: NextResponse) => {
  res.cookies.set(SESSION_HINT_COOKIE, '1', {
    httpOnly: false, // 👁️ MUST be readable by JS — that's the whole point
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60, // 7 days (≈ Better Auth session lifetime)
    path: '/',
  });
};

// 🗑️ Drop the hint (logout / self-heal on invalid session)
export const clearSessionHintCookie = (res: NextResponse) => {
  res.cookies.delete(SESSION_HINT_COOKIE);
};
