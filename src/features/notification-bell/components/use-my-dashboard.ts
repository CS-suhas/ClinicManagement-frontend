"use client";

import { useDashboard } from "@/features/dashboard/api";

export type MyDashboardResult = {
  data: NonNullable<ReturnType<typeof useDashboard>["data"]> | null;
  reload: () => void;
};

export function useMyDashboard(userKey: string | null): MyDashboardResult {
  const { data, refetch } = useDashboard(userKey !== null);
  return {
    data: userKey === null ? null : (data ?? null),
    reload: (): void => void refetch(),
  };
}
