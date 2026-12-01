import type { ProviderGender } from "@/features/providers/schemas";
import { providerFullName } from "@/features/providers/utils";
import type { Clinic, ProviderDirectoryEntry } from "../schemas";
import type { DoctorProfile } from "../types";

const GENDER_KEYS = {
  MALE: "male",
  FEMALE: "female",
  OTHER: "other",
} as const satisfies Record<ProviderGender, string>;

export function toDoctorProfile(
  provider: ProviderDirectoryEntry,
  clinic: Clinic | undefined,
): DoctorProfile {
  return {
    id: provider.id,
    name: `Dr. ${providerFullName(provider)}`,
    specialties: [provider.specialty],
    clinicId: provider.clinicId,
    clinicName: provider.clinicName ?? clinic?.name ?? "",
    location: clinic?.address ?? null,
    phone: clinic?.phoneNumber || null,
    consultationFee: provider.fee ?? undefined,
    gender: provider.gender ? GENDER_KEYS[provider.gender] : undefined,
  };
}
