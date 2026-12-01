import type { VerificationStatus } from "@/features/auth/schemas";
import type { Provider } from "@/features/providers/schemas";

export type ApprovalTab = VerificationStatus;

export type DoctorApprovals = {
  providers: Provider[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  verify: (row: Provider) => void;
  reject: (row: Provider) => void;
  verifyMany: (rows: Provider[], clear: () => void) => Promise<void>;
};
