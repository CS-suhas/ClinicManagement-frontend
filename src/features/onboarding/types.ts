import type { Gender } from "@/lib/api";

export type ProviderRegistration = {
  clinicId: string;
  firstName: string;
  lastName: string;
  specialty: string;
  fee: number | null;
  gender: Gender | null;
};

export type OnboardingChoice = "patient" | "doctor";

export type OnboardingStep = "role" | "patient" | "doctor" | "status" | "done";
