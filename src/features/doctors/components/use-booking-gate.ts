"use client";

import { useRouter } from "next/navigation";
import { type Dispatch, type SetStateAction, useState } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { canBookOnline } from "@/features/auth/permissions";
import type { CurrentUser } from "@/features/auth/schemas";
import type { DoctorProfile } from "./doctor-profile";
import type { DoctorBookingResult } from "./use-doctor-booking";
import { useDoctorBooking } from "./use-doctor-booking";

export type BookingGate = {
  booking: DoctorBookingResult;
  requestBooking: (doctor: DoctorProfile, returnTo: string) => void;
  accessOpen: boolean;
  setAccessOpen: Dispatch<SetStateAction<boolean>>;
  user: CurrentUser | null;
};

export function useBookingGate(): BookingGate {
  const booking = useDoctorBooking();
  const { user, loading } = useAuth();
  const router = useRouter();
  const [accessOpen, setAccessOpen] = useState(false);

  function requestBooking(doctor: DoctorProfile, returnTo: string): void {
    if (loading) return;
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (!canBookOnline(user)) {
      setAccessOpen(true);
      return;
    }
    booking.startBooking(doctor);
  }

  return { booking, requestBooking, accessOpen, setAccessOpen, user };
}
