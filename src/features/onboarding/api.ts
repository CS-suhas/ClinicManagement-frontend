import { type Gender, newId } from "@/lib/api";
import { useCreateMyPatientProfile } from "@/lib/api/gen/me/me";
import { useRegisterProvider as useRegisterProviderMutation } from "@/lib/api/gen/providers/providers";
import { PROVIDER_CHANGES } from "@/lib/query-client";
import type { PatientForm } from "./schemas";

type CreatePatientProfileMutation = ReturnType<
  typeof useCreateMyPatientProfile
>;
type RegisterProviderMutation = ReturnType<typeof useRegisterProviderMutation>;

export type ProviderRegistration = {
  clinicId: string;
  firstName: string;
  lastName: string;
  specialty: string;
  fee: number | null;
  gender: Gender | null;
};

export function useCreatePatientProfile() {
  const create = useCreateMyPatientProfile({
    mutation: { meta: { invalidates: ["patients", "dashboard"] } },
  });
  return (
    values: PatientForm,
  ): ReturnType<CreatePatientProfileMutation["mutateAsync"]> =>
    create.mutateAsync({ data: { id: newId(), ...values } });
}

export function useRegisterProvider() {
  const register = useRegisterProviderMutation({
    mutation: { meta: { invalidates: PROVIDER_CHANGES } },
  });
  return ({
    fee,
    gender,
    ...values
  }: ProviderRegistration): ReturnType<
    RegisterProviderMutation["mutateAsync"]
  > =>
    register.mutateAsync({
      data: {
        id: newId(),
        ...values,
        fee: fee ?? undefined,
        gender: gender ?? undefined,
      },
    });
}
