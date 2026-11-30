import { useGetMyDashboard } from "@/lib/api/gen/me/me";

const REFRESH_MS = 60_000;

export const useDashboard = (enabled = true) =>
  useGetMyDashboard({
    query: {
      enabled,
      refetchInterval: REFRESH_MS,
    },
  });
