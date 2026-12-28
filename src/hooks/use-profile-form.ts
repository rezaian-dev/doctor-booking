'use client';

import { invalidateActionCache } from "@/lib/client/action-cache";
import { uploadAvatar as uploadAvatarAction, deleteAvatar as deleteAvatarAction, updateProfile } from "@/lib/actions/profile";
import { invalidateSessionSummary } from "@/hooks/use-session-summary";
import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { profileSchema } from '@/lib/validations/profile';
import { UserProfile } from '@/types/patient';

interface AvatarState {
  file: File | null;
  preview: string;
  shouldDelete: boolean;
}

// 🚪 Thrown after a 401 so callers can bail out without re-toasting
const UNAUTHORIZED = 'Unauthorized';


export function useProfileForm(initialProfile: UserProfile) {
  const router = useRouter();
  const [isEdit, setIsEdit] = useState(false);
  const [isPending, startTransition] = useTransition();

  const blankAvatar = (preview = initialProfile.imageUrl || ''): AvatarState => ({
    file: null,
    preview,
    shouldDelete: false,
  });

  const [avatar, setAvatar] = useState<AvatarState>(blankAvatar);

  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: initialProfile,
  });

  // 🔒 Centralized session-expired handling (toast + redirect)
  const sessionExpired = () => {
    toast.error('نشست منقضی شده است');
    router.push('/auth/login');
  };

  const handleCancel = () => {
    form.reset(initialProfile);
    setAvatar(blankAvatar());
    setIsEdit(false);
  };

  // 🖼️ Server Actions (no /api/profile fetch)
  const uploadAvatar = async (file: File): Promise<string> => {
    const body = new FormData();
    body.append('avatar', file);
    const res = await uploadAvatarAction(body);
    if (!res.ok) {
      if (res.code === 'UNAUTHORIZED') { sessionExpired(); throw new Error(UNAUTHORIZED); }
      throw new Error(res.error);
    }
    return res.avatar;
  };

  const deleteAvatar = async (): Promise<void> => {
    const res = await deleteAvatarAction();
    if (!res.ok) {
      if (res.code === 'UNAUTHORIZED') { sessionExpired(); throw new Error(UNAUTHORIZED); }
      throw new Error(res.error);
    }
  };

  // 🖼️ Resolve the avatar (delete / upload / keep) before saving the profile
  const resolveAvatar = async (): Promise<string> => {
    if (avatar.shouldDelete) { await deleteAvatar(); return ''; }
    if (avatar.file) return uploadAvatar(avatar.file);
    return initialProfile.imageUrl || '';
  };

  const onSubmit = form.handleSubmit((data) => {
    startTransition(async () => {
      try {
        let newAvatar = initialProfile.imageUrl || '';
        try {
          newAvatar = await resolveAvatar();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'خطا در پردازش تصویر';
          if (msg === UNAUTHORIZED) return;
          toast.error(msg);
        }

        const result = await updateProfile(data);

        if (!result.ok) {
          if (result.code === 'UNAUTHORIZED') { sessionExpired(); return; }
          const conflict =
            result.field === 'phone' ? 'این شمارهٔ موبایل قبلاً ثبت شده است.'
            : result.field === 'email' ? 'این ایمیل قبلاً ثبت شده است.'
            : result.error || 'خطایی رخ داده است.';
          toast.error(conflict);
          return;
        }

        // 🔄 Revalidate the profile page AND the header payload (the session summary) so the
        //    avatar + name in the header update live — no manual refresh. ✨
        invalidateActionCache('profile');
        invalidateSessionSummary();
        router.refresh(); // ✅ Re-sync server components with the new data

        toast.success('پروفایل به‌روزرسانی شد');
        setIsEdit(false);
        setAvatar(blankAvatar(newAvatar));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'خطا';
        if (msg !== UNAUTHORIZED) toast.error(msg);
      }
    });
  });

  return { form, isEdit, setIsEdit, loading: isPending, avatar, setAvatar, handleCancel, onSubmit };
}
