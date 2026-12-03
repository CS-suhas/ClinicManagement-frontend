import type { Dispatch, SetStateAction } from "react";
import type { CurrentUser } from "@/features/auth/schemas";
import type { CreatedResponse, PatientResponse } from "@/lib/api";
import type { AppointmentSettings } from "./schemas";

export type BookAppointmentResult = {
  isPending: boolean;
  mutateAsync: (input: {
    patientId: string;
    providerId: string;
    dateTime: string;
    reasonForVisit: string;
  }) => Promise<CreatedResponse>;
};

export type DoctorFilterValues = {
  gender: "all" | "male" | "female" | "other";
  specialty: string;
  fee: [number, number];
};

export type DoctorProfile = {
  id: string;
  name: string;
  specialties: string[];
  clinicId: string;
  clinicName: string;
  location: string | null;
  phone: string | null;
  qualifications?: string;
  rating?: number;
  experienceYears?: number;
  consultationFee?: number;
  gender?: "male" | "female" | "other";
};

export type SlotPeriod = "Morning" | "Afternoon" | "Evening";

export type TimeSlot = {
  value: string;
  label: string;
  period: SlotPeriod;
  unavailable: boolean;
};

export type BookableDoctorResult = {
  data: DoctorProfile | null | undefined;
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export type BookingGate = {
  booking: DoctorBookingResult;
  requestBooking: (doctor: DoctorProfile, returnTo: string) => void;
  accessOpen: boolean;
  setAccessOpen: Dispatch<SetStateAction<boolean>>;
  user: CurrentUser | null;
};

export type BookingDetails = {
  reasonForVisit: string;
};

export type BookingChoice = {
  doctor: DoctorProfile;
  dateTime: string;
};

export type DoctorBookingResult = {
  slotDoctor: DoctorProfile | null;
  startBooking: (chosen: DoctorProfile) => void;
  cancelSlotPicking: () => void;
  settings: AppointmentSettings | undefined;
  settingsError: string | null;
  retrySettings: () => void;
  dateKey: string;
  setDateKey: Dispatch<SetStateAction<string>>;
  bookedStarts: string[] | undefined;
  busyError: string | null;
  retryBusy: () => void;
  choice: BookingChoice | null;
  chooseSlot: (chosen: DoctorProfile, dateTime: string) => void;
  backToSlots: () => void;
  reasonForVisit: string;
  setReasonForVisit: (reasonForVisit: string) => void;
  patient: PatientResponse | undefined;
  patientError: string | null;
  confirmed: boolean;
  confirm: (details: BookingDetails) => Promise<void>;
  finish: () => void;
  submitting: boolean;
  formError: string | null;
};
