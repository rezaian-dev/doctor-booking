'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getProfile } from '@/lib/actions/profile';
import { useActionCache } from '@/lib/client/action-cache';
import ProfileCard from './profile-card';
import { UserProfile } from '@/types/patient';
import ProfileSkeleton from '@/components/features/profile/profile-skeleton';
import ProfileError from '@/components/features/profile/profile-error';

// 📄 Main profile component
export default function ProfileContent() {
  const router = useRouter();

  // 📄 Profile via the getProfile Server Action (shared client cache, cleared on logout/login)
  const { data: profile, error, isLoading, reload } = useActionCache<UserProfile | null>(
    'profile',
    getProfile,
  );

  // 🔐 Signed out (or session expired) → canonical auth route
  useEffect(() => {
    if (profile === null) router.push('/auth/login');
  }, [profile, router]);

  // 🔄 Show loading skeleton
  if (isLoading) return <ProfileSkeleton />;

  // ❌ Show error for failed reads
  if (error) return <ProfileError onRetry={() => void reload()} />;

  // ✅ Render profile card (null = signed out, redirecting)
  if (!profile) return <ProfileSkeleton />;

  return <ProfileCard initialProfile={profile} />;
}
