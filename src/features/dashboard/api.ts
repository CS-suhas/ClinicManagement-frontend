import type { UseQueryResult } from "@tanstack/react-query";
import { type getMyDashboard, useGetMyDashboard } from "@/lib/api/gen/me/me";

const REFRESH_MS = 60_000;

export function useDashboard(
  enabled = true,
): UseQueryResult<
  Awaited<ReturnType<typeof getMyDashboard>> | undefined,
  Error | null
> {
  return useGetMyDashboard({
    query: {
      enabled,
      refetchInterval: REFRESH_MS,
    },
  });
}
