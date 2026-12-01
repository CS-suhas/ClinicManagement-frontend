import type { AppointmentListItem, Patient, PatientVisit } from "./schemas";

export type ExportableRoster = {
  patient: Patient;
  lastVisit?: PatientVisit | null;
  nextVisit?: PatientVisit | null;
};

export type PatientVisits = {
  latestVisit?: AppointmentListItem;
  lastVisit?: AppointmentListItem;
  nextVisit?: AppointmentListItem;
};
