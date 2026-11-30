import type { Schemas } from "@/lib/api";

export const ROLES = ["patient", "doctor", "admin", "clinicadmin"] as const;
export type Role = (typeof ROLES)[number];

export type VerificationStatus = Schemas["ProviderVerificationStatus"];

export type CurrentUser = Omit<
  Schemas["MeResponse"],
  "subject" | "roles" | "displayName"
> & {
  subject: string;
  roles: Role[];
  displayName: string;
};

export type SignInOptions = {
  returnTo?: string;
  register?: boolean;
};
