"use server";

// 🩺 Server Action for the /doctors list. Replaces GET /api/doctors on the client (SWR).
//    `query` is the canonical querystring from buildDoctorsApiParams().
import { searchDoctors, type DoctorSearchResult } from "@/lib/services/doctor-search";

export async function getDoctorsList(query: string): Promise<DoctorSearchResult> {
  return searchDoctors(new URLSearchParams(query));
}
