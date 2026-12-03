import { z } from "zod";
import {
  type AppointmentListResponse,
  allergySeverityValues,
  type PatientAllergyResponse,
  type PatientListItemResponse,
  type PatientResponse,
  type PatientSummaryAllergy,
  type PatientSummaryPatient,
  type PatientVisitCounts,
  type PatientVisitResponse,
  type RosterVisit,
} from "@/lib/api";
import {
  pastDate,
  requiredEmail,
  requiredPhone,
  requiredText,
} from "@/lib/validation";

export type Patient = PatientResponse;
export type PatientListItem = PatientListItemResponse;
export type PatientAllergy = PatientAllergyResponse;
export type PatientVisit = RosterVisit;
export type AppointmentListItem = AppointmentListResponse;
export type {
  PatientSummaryAllergy,
  PatientSummaryPatient,
  PatientVisitCounts,
};
export type PatientRecentVisit = PatientVisitResponse;

export type PatientRow = {
  id: string;
  patient: PatientListItem;
  lastVisit?: PatientVisit | null;
  nextVisit?: PatientVisit | null;
  latestVisit?: { reasonForVisit: string | null } | null;
  provider?: { id: string; name: string; specialty: string };
};

export type PatientSummary = {
  patient: PatientSummaryPatient | null;
  allergies: PatientSummaryAllergy[] | null;
  lastVisit: PatientRecentVisit | null;
  nextVisit: PatientRecentVisit | null;
  counts: PatientVisitCounts | null;
  recent: PatientRecentVisit[] | null;
};

export const patientForm = z.object({
  firstName: requiredText("First name"),
  lastName: requiredText("Last name"),
  dateOfBirth: pastDate("Date of birth"),
  email: requiredEmail(),
  phoneNumber: requiredPhone(),
});
export type PatientForm = z.infer<typeof patientForm>;

export const patientDefaults: PatientForm = {
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  email: "",
  phoneNumber: "",
};

export const patientAllergyForm = z.object({
  allergyId: requiredText("Allergy"),
  severity: z
    .string()
    .pipe(z.enum(allergySeverityValues, "Severity is required")),
  notes: z.string(),
});
export type PatientAllergyForm = z.input<typeof patientAllergyForm>;
export type PatientAllergyValues = z.output<typeof patientAllergyForm>;

export const patientAllergyDefaults: PatientAllergyForm = {
  allergyId: "",
  severity: "",
  notes: "",
};
