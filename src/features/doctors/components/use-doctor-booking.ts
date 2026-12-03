"use client";

import { useState } from "react";
import { useAppointmentSettings } from "@/features/appointments/api";
import { useAuth } from "@/features/auth/auth-provider";
import { canBookOnline } from "@/features/auth/permissions";
import { ApiError } from "@/lib/api";
import { clinicDateKey, toOffsetDateTime } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/utils";
import { useBookAppointment, useBusyStarts, usePatient } from "../api";
import type {
  BookingChoice,
  BookingDetails,
  DoctorBookingResult,
  DoctorProfile,
} from "../types";
import { bookingTimeError, overlapsBusyStart } from "../utils";

export const SLOT_TAKEN_MESSAGE =
  "That time was just taken — pick another slot";

export function useDoctorBooking(): DoctorBookingResult {
  const { user } = useAuth();
  const book = useBookAppointment();

  const [doctor, setDoctor] = useState<DoctorProfile | null>(null);
  const [choice, setChoice] = useState<BookingChoice | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [dateKey, setDateKey] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [reasonForVisit, setReasonForVisit] = useState("");
  const providerId = (choice?.doctor ?? doctor)?.id;
  const ownPatientId =
    user && canBookOnline(user) ? user.patient?.id : undefined;

  const detailsPatientId = choice ? ownPatientId : undefined;
  const ownPatient = usePatient(detailsPatientId);
  const settings = useAppointmentSettings();
  const busy = useBusyStarts(providerId, dateKey);

  const busyStarts = busy.data ?? [];

  async function confirm(details: BookingDetails): Promise<void> {
    if (!choice || !ownPatientId) return;
    setFormError(null);
    try {
      if (!settings.data)
        throw new Error(
          "Appointment settings could not be loaded from the API.",
        );
      const reasonForVisit = details.reasonForVisit.trim();
      const timeError = bookingTimeError(choice.dateTime, settings.data);
      if (timeError)
        throw new Error(`${timeError}. Go back and pick another time.`);
      if (
        overlapsBusyStart(
          toOffsetDateTime(choice.dateTime),
          settings.data.appointmentDurationMinutes,
          busyStarts,
        )
      )
        throw new Error(SLOT_TAKEN_MESSAGE);

      try {
        await book.mutateAsync({
          patientId: ownPatientId,
          providerId: choice.doctor.id,
          dateTime: choice.dateTime,
          reasonForVisit,
        });
      } catch (e) {
        if (e instanceof ApiError && e.status === 409)
          throw new Error(SLOT_TAKEN_MESSAGE);
        throw e;
      }
      setConfirmed(true);
    } catch (e) {
      setFormError(getErrorMessage(e));
    }
  }

  function finish(): void {
    setChoice(null);
    setDoctor(null);
    setDateKey("");
    setConfirmed(false);
    setFormError(null);
    setReasonForVisit("");
  }

  return {
    slotDoctor: doctor,
    startBooking: (chosen: DoctorProfile): void => {
      setDateKey(clinicDateKey(Date.now()));
      setDoctor(chosen);
    },
    cancelSlotPicking: (): void => {
      setDoctor(null);
      setReasonForVisit("");
    },
    settings: settings.data,
    settingsError: settings.error ? getErrorMessage(settings.error) : null,
    retrySettings: (): void => void settings.refetch(),
    dateKey,
    setDateKey,
    bookedStarts: busyStarts,
    busyError: busy.error ? getErrorMessage(busy.error) : null,
    retryBusy: (): void => void busy.refetch(),
    choice,
    chooseSlot: (chosen: DoctorProfile, dateTime: string): void => {
      setFormError(null);
      setChoice({ doctor: chosen, dateTime });
      setDoctor(null);
    },
    backToSlots: (): void => {
      if (choice) setDoctor(choice.doctor);
      setChoice(null);
      setFormError(null);
    },
    reasonForVisit,
    setReasonForVisit,
    patient: ownPatient.data,
    patientError: ownPatient.error ? getErrorMessage(ownPatient.error) : null,
    confirmed,
    confirm,
    finish,
    submitting: book.isPending,
    formError,
  };
}
