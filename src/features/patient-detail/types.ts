import type { ApiError } from "@/lib/api";

export type PatientAccess =
  | { state: "checking" }
  | { state: "error"; error: ApiError; retry: () => void }
  | { state: "denied" }
  | { state: "allowed"; readOnly: boolean };

export type PatientTab = "overview" | "appointments" | "allergies";
