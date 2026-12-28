'use client';

import { FC, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { mutate } from 'swr';
import { toast } from 'sonner';
import { LoginPhoneInput, loginPhoneSchema, OtpInput, otpSchema } from '@/lib/validations/auth';
import { notifyAuthChange, markSessionHintClient, SESSION_SUMMARY_KEY } from '@/lib/auth/session-hint';
import { authClient, authErrorMessage } from '@/lib/better-auth/client';
import { toEnDigits } from '@/lib/utils/persian-format';
import { AuthForm } from '@/components/features/auth/auth-form';
import { LoginPhoneStep } from '@/components/features/auth/login-phone-step';
import { OTPVerificationStep } from '@/components/features/auth/otp-verification-step';

type Step = 'phone' | 'otp';

const Page: FC = () => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');

  const loginForm = useForm<LoginPhoneInput>({ resolver: zodResolver(loginPhoneSchema) });
  const otpForm = useForm<OtpInput>({ resolver: zodResolver(otpSchema) });
  const otpValue = useWatch({ control: otpForm.control, name: 'otp' });

  // ✅ Session established → warm the header, drop stale profile cache, soft-navigate
  const finishLogin = () => {
    const callbackUrl = new URLSearchParams(window.location.search).get('callbackUrl') || '/profile';
    markSessionHintClient();
    mutate(SESSION_SUMMARY_KEY, undefined, { revalidate: true });
    mutate('/api/profile', undefined, { revalidate: false });
    notifyAuthChange();
    startTransition(() => {
      router.push(callbackUrl);
    });
  };

  // 🔐 Phone + password (Better Auth phone-number plugin)
  const onLogin = async (data: LoginPhoneInput) => {
    const { error } = await authClient.signIn.phoneNumber({
      phoneNumber: data.phone,
      password: data.password,
      rememberMe: true,
    });

    if (error?.code === 'PHONE_NUMBER_NOT_VERIFIED') {
      // 📱 Account exists but the phone was never verified → Better Auth already sent a code
      setPhone(data.phone);
      otpForm.reset();
      setStep('otp');
      toast.info('کد تأیید به شماره شما ارسال شد');
      return;
    }
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }

    toast.success('ورود موفق!');
    finishLogin();
  };

  // ✅ Verify the phone for an account that could not sign in yet
  const onVerify = async (data: OtpInput) => {
    const { error } = await authClient.phoneNumber.verify({ phoneNumber: phone, code: data.otp });
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    toast.success('ورود موفق!');
    finishLogin();
  };

  const onResend = async () => {
    const { error } = await authClient.phoneNumber.sendOtp({ phoneNumber: phone });
    if (error) toast.error(authErrorMessage(error));
    else {
      otpForm.reset();
      toast.success('کد جدید ارسال شد');
    }
  };

  return (
    <AuthForm
      title="ورود به دکتر رزرو"
      description={step === 'phone' ? 'شماره موبایل خود را وارد کنید' : 'کد ارسال شده را وارد کنید'}
      footerText="حساب کاربری ندارید؟"
      footerLinkText="ثبت‌نام کنید"
      footerLinkHref="/auth/register"
    >
      {step === 'phone' ? (
        <LoginPhoneStep
          register={loginForm.register}
          errors={loginForm.formState.errors}
          isSubmitting={loginForm.formState.isSubmitting || isPending}
          onSubmit={loginForm.handleSubmit(onLogin)}
        />
      ) : (
        <OTPVerificationStep
          otpValue={otpValue ?? ''}
          onOtpChange={(v) =>
            otpForm.setValue('otp', toEnDigits(v).replace(/\D/g, '').slice(0, 5), { shouldValidate: true })
          }
          otpError={otpForm.formState.errors.otp?.message ?? ''}
          attemptsLeft={null}
          isSubmitting={otpForm.formState.isSubmitting || isPending}
          onSubmit={otpForm.handleSubmit(onVerify)}
          onResend={onResend}
          onBack={() => {
            otpForm.reset();
            setStep('phone');
          }}
          phoneNumber={phone}
        />
      )}
    </AuthForm>
  );
};

export default Page;
