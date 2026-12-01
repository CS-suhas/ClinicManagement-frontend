import type { JSX } from "react";
import type { PatientTab } from "../types";
import { PatientDetailView } from "./patient-detail-view";

const TABS: PatientTab[] = ["overview", "appointments", "allergies"];

export function PatientDetailPage({
  patientId,
  tab,
}: {
  patientId: string;
  tab?: string | string[];
}): JSX.Element {
  const initialTab = TABS.find((value) => value === tab) ?? "overview";
  return <PatientDetailView patientId={patientId} initialTab={initialTab} />;
}
