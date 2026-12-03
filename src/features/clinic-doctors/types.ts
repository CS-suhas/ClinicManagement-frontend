import type { VerificationStatus } from "@/features/auth/schemas";
import type { Provider } from "@/features/providers/schemas";

export type Decision = "admit" | "decline";

export type ClinicDoctors = {
  doctors: Provider[];
  byStatus: (status: VerificationStatus) => Provider[];
  loading: boolean;
  error: string | null;
  pendingId: string | null;
  reload: () => void;
  verify: (row: Provider) => void;
  reject: (row: Provider) => void;
};
