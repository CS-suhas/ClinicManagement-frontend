import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { hasRole } from "@/features/auth/permissions";
import {
  type PagedList,
  pageQuery,
  usePagedList,
} from "@/hooks/use-paged-list";
import { newId } from "@/lib/api";
import type { ErrorType } from "@/lib/api/fetcher";
import {
  type deleteAllergyType,
  type getAllergyTypePatients,
  getSearchAllergyTypesQueryOptions,
  type searchAllergyTypes,
  useCreateAllergyType,
  useDeleteAllergyType as useDeleteAllergyTypeMutation,
  useGetAllergyTypePatients,
  useUpdateAllergyType,
} from "@/lib/api/gen/allergy-types/allergy-types";
import type { AllergyTypeForm } from "./schemas";

export function useAllergyTypeList(): PagedList<
  Awaited<ReturnType<typeof searchAllergyTypes>>
> {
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

export function useDeleteAllergyType(): UseMutationResult<
  Awaited<ReturnType<typeof deleteAllergyType>>,
  ErrorType<unknown>,
  { id: string }
> {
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

export function useAllergyPatients(allergyId: string): UseQueryResult<
  Awaited<ReturnType<typeof getAllergyTypePatients>>,
  ErrorType<unknown>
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
