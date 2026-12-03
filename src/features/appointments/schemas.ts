import { z } from "zod";
import type {
  AppointmentStatus as ApiAppointmentStatus,
  AppointmentListResponse,
  AppointmentRequest,
  AppointmentSettingsResponse,
  ProviderResponse,
} from "@/lib/api";
import { clockToMinutes, isWithinClinicHours } from "./utils";

export type AppointmentListItem = AppointmentListResponse;
export type AppointmentSettings = AppointmentSettingsResponse;
export type AppointmentInput = Pick<
  AppointmentRequest,
  "patientId" | "providerId" | "appointmentDateTime" | "reasonForVisit"
>;
export type Provider = ProviderResponse;

export type AppointmentStatus = ApiAppointmentStatus;

export const APPOINTMENT_ACTIONS = [
  "confirm",
  "decline",
  "complete",
  "cancel",
] as const;
export type AppointmentAction = (typeof APPOINTMENT_ACTIONS)[number];

const clockTime = z.string().refine((time) => clockToMinutes(time) !== null);

export const appointmentSettingsSchema = z
  .object({
    appointmentDurationMinutes: z.number().int().positive(),
    clinicOpeningTime: clockTime,
    clinicClosingTime: clockTime,
    clinicTimeZone: z.string(),
  })
  .refine(
    ({ clinicOpeningTime, clinicClosingTime }) =>
      (clockToMinutes(clinicOpeningTime) ?? 0) <
      (clockToMinutes(clinicClosingTime) ?? 0),
  );

export type AppointmentFormValues = {
  patientId: string;
  clinicId: string;
  providerId: string;
  appointmentDateTime: string;
  reasonForVisit: string;
};

export const appointmentDefaults: AppointmentFormValues = {
  patientId: "",
  clinicId: "",
  providerId: "",
  appointmentDateTime: "",
  reasonForVisit: "",
};

function scheduleError(
  dateTime: string,
  settings: AppointmentSettings,
): string | null {
  const timeMatch = /T(\d{2}):(\d{2})/.exec(dateTime);
  if (
    !timeMatch ||
    clockToMinutes(settings.clinicOpeningTime) === null ||
    clockToMinutes(settings.clinicClosingTime) === null
  )
    return "Appointment settings or time are invalid";
  const startMinutes = Number(timeMatch[1]) * 60 + Number(timeMatch[2]);
  if (!isWithinClinicHours(startMinutes, settings))
    return `Appointment must fit within clinic hours ${settings.clinicOpeningTime.slice(0, 5)}–${settings.clinicClosingTime.slice(0, 5)}`;
  return null;
}

export function appointmentForm(
  settings: AppointmentSettings | undefined,
  clinicOfProvider: (providerId: string) => Promise<string | null>,
): z.ZodType<AppointmentFormValues, AppointmentFormValues> {
  return z
    .object({
      patientId: z.string(),
      clinicId: z.string(),
      providerId: z.string(),
      appointmentDateTime: z.string(),
      reasonForVisit: z.string().trim(),
    })
    .superRefine(async (values, ctx): Promise<void> => {
      function fail(path: keyof AppointmentFormValues, message: string): void {
        ctx.addIssue({ code: "custom", path: [path], message });
      }
      if (!values.patientId.trim()) fail("patientId", "Patient is required");
      if (!values.providerId.trim()) fail("providerId", "Provider is required");
      if (!values.appointmentDateTime.trim())
        fail("appointmentDateTime", "Date & time is required");
      else if (Number.isNaN(Date.parse(values.appointmentDateTime)))
        fail("appointmentDateTime", "Invalid date");
      else if (settings) {
        const message = scheduleError(values.appointmentDateTime, settings);
        if (message) fail("appointmentDateTime", message);
      }
      if (!values.clinicId) {
        fail("clinicId", "Clinic is required");
        return;
      }
      if (!values.providerId.trim()) return;
      const providerClinic = await clinicOfProvider(values.providerId);
      if (providerClinic === null)
        fail("providerId", "Could not check the provider's clinic");
      else if (providerClinic !== values.clinicId)
        fail("providerId", "Select a provider from the selected clinic");
    });
}
