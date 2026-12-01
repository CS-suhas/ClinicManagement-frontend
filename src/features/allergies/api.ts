import { useAuth } from "@/features/auth/auth-provider";
import { hasRole } from "@/features/auth/permissions";
import {
  type PagedList,
  pageQuery,
  usePagedList,
} from "@/hooks/use-paged-list";
import type {
  Mutation,
  PagedResponseOfAllergyTypeResponse,
  PatientResponse,
  Query,
} from "@/lib/api";
import { newId } from "@/lib/api";
import {
  getSearchAllergyTypesQueryOptions,
  useCreateAllergyType,
  useDeleteAllergyType as useDeleteAllergyTypeMutation,
  useGetAllergyTypePatients,
  useUpdateAllergyType,
} from "@/lib/api/gen/allergy-types/allergy-types";
import type { AllergyTypeForm } from "./schemas";

export function useAllergyTypeList(): PagedList<PagedResponseOfAllergyTypeResponse> {
  return usePagedList((page) =>
    getSearchAllergyTypesQueryOptions(pageQuery(page)),
  );
}

const ALLERGY_TYPE_CHANGES = ["allergy-types", "patients"] as const;

export function useSaveAllergyType(): (
  id: string | undefined,
  values: AllergyTypeForm,
) => Promise<unknown> {
  const create = useCreateAllergyType({
    mutation: {
      meta: { invalidates: ALLERGY_TYPE_CHANGES, success: "Allergy added" },
    },
  });
  const update = useUpdateAllergyType({
    mutation: {
      meta: { invalidates: ALLERGY_TYPE_CHANGES, success: "Allergy saved" },
    },
  });
  return (id: string | undefined, values: AllergyTypeForm): Promise<unknown> =>
    id
      ? update.mutateAsync({ id, data: { id, ...values } })
      : create.mutateAsync({ data: { id: newId(), ...values } });
}

export function useDeleteAllergyType(): Mutation<void, { id: string }> {
  return useDeleteAllergyTypeMutation({
    mutation: {
      meta: {
        invalidates: ["allergy-types"],
        success: "Allergy deleted",
        error: "Could not delete allergy",
      },
    },
  });
}

export function useAllergyPatients(allergyId: string): Query<
  PatientResponse[]
> & {
  allowed: boolean;
} {
  const { user } = useAuth();
  const allowed = hasRole(user, "admin", "clinicadmin", "doctor");
  const query = useGetAllergyTypePatients(allergyId, {
    query: { enabled: allowed },
  });
  return { ...query, allowed };
}
