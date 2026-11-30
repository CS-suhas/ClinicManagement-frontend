import type { MeResponse, ProviderVerificationStatus } from "@/lib/api";

export const ROLES = ["patient", "doctor", "admin", "clinicadmin"] as const;
export type Role = (typeof ROLES)[number];

export type VerificationStatus = ProviderVerificationStatus;

export type CurrentUser = Omit<
  MeResponse,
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
