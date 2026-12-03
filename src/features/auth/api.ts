import { queryOptions, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { getCurrentUser as fetchCurrentUser } from "@/lib/api/gen/me/me";
import { session } from "@/lib/auth/session";
import type { PublicAccess } from "@/lib/runtime-config";
import { runtimeConfig } from "@/lib/runtime-config";
import { isOneOf } from "@/lib/utils";
import { type CurrentUser, ROLES } from "./schemas";

export const ME_KEY = ["me"];

export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (!(await session.hasSession())) return null;
  try {
    const me = await fetchCurrentUser();
    const subject = me.subject ?? "";
    return {
      ...me,
      subject,
      roles: me.roles.filter((role) => isOneOf(ROLES, role)),
      displayName: me.displayName ?? subject,
      clinicAdminOf: me.clinicAdminOf ?? [],
    };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      await session.clear();
      return null;
    }
    throw e;
  }
}

export const meQueryOptions = queryOptions({
  queryKey: ME_KEY,
  queryFn: (): Promise<CurrentUser | null> =>
    getCurrentUser().catch(() => null),
  staleTime: Number.POSITIVE_INFINITY,
});

export function usePublicAccess(): PublicAccess | undefined {
  return useQuery({
    queryKey: ["public-access"],
    queryFn: () => runtimeConfig.publicAccess(),
    staleTime: Number.POSITIVE_INFINITY,
  }).data;
}
