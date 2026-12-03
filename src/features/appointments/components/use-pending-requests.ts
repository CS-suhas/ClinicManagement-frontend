"use client";

import { getErrorMessage } from "@/lib/utils";
import { usePendingRequestsQuery } from "../api";
import type { PendingRequestsResult } from "../types";

export function usePendingRequests(
  providerId: string | null,
  todayKey: string | null,
): PendingRequestsResult {
  const { data, error, isLoading, refetch } = usePendingRequestsQuery(
    providerId,
    todayKey,
  );
  const items = data?.items ?? [];
  return {
    items,
    more: (data?.totalCount ?? 0) > items.length,
    error: error ? getErrorMessage(error) : null,
    loading: isLoading,
    reload: (): void => void refetch(),
  };
}
