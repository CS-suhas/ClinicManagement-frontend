"use client";

import { useDashboard } from "@/features/dashboard/api";
import type { MyDashboardResult } from "../types";

export function useMyDashboard(userKey: string | null): MyDashboardResult {
  const { data, refetch } = useDashboard(userKey !== null);
  return {
    data: userKey === null ? null : (data ?? null),
    reload: (): void => void refetch(),
  };
}
