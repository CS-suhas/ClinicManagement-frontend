export type PatientAccess =
  | { state: "checking" }
  | { state: "denied" }
  | { state: "allowed"; readOnly: boolean };

export type PatientTab = "overview" | "appointments" | "allergies";
