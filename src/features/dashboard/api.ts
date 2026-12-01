import type { MeDashboardResponse, Query } from "@/lib/api";
import { useGetMyDashboard } from "@/lib/api/gen/me/me";

const REFRESH_MS = 60_000;

export function useDashboard(enabled = true): Query<MeDashboardResponse> {
  const query = useGetMyDashboard({
    query: {
      enabled,
      refetchInterval: REFRESH_MS,
    },
  });
  return query;
}
