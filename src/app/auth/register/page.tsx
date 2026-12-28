'use client';

import { FC, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch, useFormState } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { mutate } from 'swr';
import { toast } from 'sonner';
import { RegisterInput, registerSchema, OtpInput, otpSchema } from '@/lib/validations/auth';
import { notifyAuthChange, markSessionHintClient, SESSION_SUMMARY_KEY } from '@/lib/auth/session-hint';
import { authClient, authErrorMessage } from '@/lib/better-auth/client';
import { isPhoneAvailable } from '@/lib/actions/auth';
import { toEnDigits } from '@/lib/utils/persian-format';
import { AuthForm } from '@/components/features/auth/auth-form';
import { SignupFormStep } from '@/components/features/auth/signup-form-step';
import { OTPVerificationStep } from '@/components/features/auth/otp-verification-step';

type Step = 'form' | 'otp';

// 📧 Better Auth requires an email on sign-up. When the visitor leaves it empty we use an
//    internal, non-deliverable address derived from the phone number (never shown as a contact).
const placeholderEmail = (phone: string) => `${phone.replace(/\D/g, '')}@phone.invalid`;

const Page: FC = () => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [step, setStep] = useState<Step>('form');
  const [account, setAccount] = useState<RegisterInput | null>(null);

  const signupForm = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });
  const otpForm = useForm<OtpInput>({ resolver: zodResolver(otpSchema) });

  const otpValue = useWatch({ control: otpForm.control, name: 'otp' });
  const signupState = useFormState({ control: signupForm.control });
  const otpState = useFormState({ control: otpForm.control });

  const finishSignup = () => {
    markSessionHintClient();
    mutate(SESSION_SUMMARY_KEY, undefined, { revalidate: true });
    mutate('/api/profile', undefined, { revalidate: false });
    notifyAuthChange();
    startTransition(() => {
      router.push('/profile');
    });
  };

  // 📝 Step 1 — create the account (Better Auth signs it in), then send the SMS code
  const handleSignup = async (data: RegisterInput) => {
    if (!(await isPhoneAvailable(data.phone))) {
      toast.error('این شماره قبلاً ثبت شده است');
      return;
    }

    const name = `${data.firstName} ${data.lastName}`;
    const email = data.email || placeholderEmail(data.phone);
    const fields = { firstName: data.firstName, lastName: data.lastName };

    let { error } = await authClient.signUp.email({ email, password: data.password, name, ...fields });
    if (error?.code === 'USER_ALREADY_EXISTS' || error?.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') {
      // 🔁 Same person retrying after an unfinished sign-up (account exists, phone never verified):
      //    continue only if the password matches that account.
      const retry = await authClient.signIn.email({ email, password: data.password });
      if (retry.error) {
        toast.error(authErrorMessage(error));
        return;
      }
      error = null;
    }
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }

    const sent = await authClient.phoneNumber.sendOtp({ phoneNumber: data.phone });
    if (sent.error) {
      toast.error(authErrorMessage(sent.error));
      return;
    }

    setAccount(data);
    otpForm.reset();
    setStep('otp');
    toast.success('کد تأیید ارسال شد');
  };

  // ✅ Step 2 — verify the phone; the signed-in account gets it attached
  const handleVerify = async (data: OtpInput) => {
    if (!account) return;
    const { error } = await authClient.phoneNumber.verify({
      phoneNumber: account.phone,
      code: data.otp,
      updatePhoneNumber: true, // 📱 attach the verified phone to the account that just signed up
    });
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    toast.success('حساب ایجاد شد');
    finishSignup();
  };

  const handleResend = async () => {
    if (!account) return;
    const { error } = await authClient.phoneNumber.sendOtp({ phoneNumber: account.phone });
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    otpForm.reset();
    toast.success('کد جدید ارسال شد');
  };

  return (
    <AuthForm
      title="ثبت‌نام در دکتر رزرو"
      description={step === 'form' ? 'اطلاعات خود را وارد کنید' : 'کد ارسال شده را وارد کنید'}
      footerText="قبلاً ثبت‌نام کرده‌اید؟"
      footerLinkText="وارد شوید"
      footerLinkHref="/auth/login"
    >
      {step === 'form' ? (
        <SignupFormStep
          register={signupForm.register}
          errors={signupState.errors}
          isSubmitting={signupState.isSubmitting}
          onSubmit={signupForm.handleSubmit(handleSignup)}
        />
      ) : (
        <OTPVerificationStep
          otpValue={otpValue ?? ''}
          onOtpChange={(v) =>
            otpForm.setValue('otp', toEnDigits(v).replace(/\D/g, '').slice(0, 5), { shouldValidate: true })
          }
          otpError={otpState.errors.otp?.message ?? ''}
          attemptsLeft={null}
          isSubmitting={otpState.isSubmitting || isPending}
          onSubmit={otpForm.handleSubmit(handleVerify)}
          onResend={handleResend}
          onBack={() => {
            // 🔙 The account already exists and is signed in; going back only re-opens the form
            otpForm.reset();
            setStep('form');
          }}
          phoneNumber={account?.phone || ''}
          userInfo={`ثبت‌نام با نام ${account?.firstName} ${account?.lastName}`}
        />
      )}
    </AuthForm>
  );
};

export default Page;
