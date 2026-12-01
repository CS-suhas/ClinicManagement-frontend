import type { CreatedResponse } from "@/lib/api";
import { newId } from "@/lib/api";
import { useCreateMyPatientProfile } from "@/lib/api/gen/me/me";
import { useRegisterProvider as useRegisterProviderMutation } from "@/lib/api/gen/providers/providers";
import { PROVIDER_CHANGES } from "@/lib/query-client";
import type { PatientForm } from "./schemas";
import type { ProviderRegistration } from "./types";

export function useCreatePatientProfile() {
  const create = useCreateMyPatientProfile({
    mutation: { meta: { invalidates: ["patients", "dashboard"] } },
  });
  return (values: PatientForm): Promise<CreatedResponse> =>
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
  }: ProviderRegistration): Promise<CreatedResponse> =>
    register.mutateAsync({
      data: {
        id: newId(),
        ...values,
        fee: fee ?? undefined,
        gender: gender ?? undefined,
      },
    });
}
