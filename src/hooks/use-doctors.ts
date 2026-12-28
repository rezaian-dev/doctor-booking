'use client';

import { useSearchParams } from 'next/navigation';
import { getDoctorsList } from '@/lib/actions/doctors-list';
import { useActionCache, invalidateActionCache } from '@/lib/client/action-cache';
import { buildDoctorsApiParams } from '@/lib/utils/doctors-query';

// 🩺 Typed shape of each doctor returned by the list action
export interface DoctorSummary {
  _id:               string;
  name:              string;
  specialty:         string;
  city:              string;
  photo:             string;
  address:           string;
  medicalCode:       string;
  hasOnlineVisit:    boolean;
  hasInPersonVisit:  boolean;
  isAvailable:       boolean;
  schedule:          { date: string; times: string[] }[];
  nextAvailableSlot: string | null;
  reviewCount:       number;
  avgRating:         number;
}

// 📦 Response envelope
export interface DoctorsApiResponse {
  doctors:    DoctorSummary[];
  totalPages: number;
}

const DOCTORS_KEY = 'doctors:';

// 🔑 Query follows the URL search params. The previous page stays visible while the next loads.
export function useDoctors() {
  const sp = useSearchParams();
  const query = buildDoctorsApiParams(sp).toString();

  return useActionCache<DoctorsApiResponse>(
    `${DOCTORS_KEY}${query}`,
    () => getDoctorsList(query) as Promise<DoctorsApiResponse>,
    { keepPreviousData: true, group: DOCTORS_KEY },
  );
}

// 🔄 After a booking/cancel, every cached /doctors query is stale.
export function invalidateDoctorsList(): void {
  invalidateActionCache(DOCTORS_KEY);
}
