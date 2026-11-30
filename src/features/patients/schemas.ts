import { z } from "zod";
import { allergySeverityValues, type Schemas } from "@/lib/api";
import {
  pastDate,
  requiredEmail,
  requiredPhone,
  requiredText,
} from "@/lib/validation";

export type Patient = Schemas["PatientResponse"];
export type PatientListItem = Schemas["PatientListItemResponse"];
export type PatientAllergy = Schemas["PatientAllergyResponse"];
export type PatientVisit = Schemas["RosterVisit"];
export type AppointmentListItem = Schemas["AppointmentListResponse"];
export type PatientSummaryPatient = Schemas["PatientSummaryPatient"];
export type PatientSummaryAllergy = Schemas["PatientSummaryAllergy"];
export type PatientVisitCounts = Schemas["PatientVisitCounts"];
export type PatientRecentVisit = Schemas["PatientVisitResponse"];

export type PatientRow = {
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
