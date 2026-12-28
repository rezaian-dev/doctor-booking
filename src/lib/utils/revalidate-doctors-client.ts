import { invalidateDoctorsList } from "@/hooks/use-doctors";

// 🔄 Realtime (client): after a book/cancel, mark every cached /doctors query stale so the
//    freed/taken slot shows instantly. Server-side revalidation happens inside the actions.
export const revalidateDoctorsClient = (): Promise<void> => {
  invalidateDoctorsList();
  return Promise.resolve();
};
