"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { canBookOnline } from "@/features/auth/permissions";
import type { BookingGate, DoctorProfile } from "../types";
import { useDoctorBooking } from "./use-doctor-booking";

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
