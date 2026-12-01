import type { ClinicResponse, ProviderResponse } from "@/lib/api";

export type ClinicDoctorRef = Pick<
  ProviderResponse,
  "id" | "firstName" | "lastName" | "specialty"
>;

export type ClinicDoctorPreview = {
  count: number;
  doctors: ClinicDoctorRef[];
};

export type ClinicSummary = {
  clinic: ClinicResponse | null;
  providerCount: number;
  providers: ClinicDoctorRef[];
  topSpecialties: string[];
  todayAppointmentCount: number | null;
};
