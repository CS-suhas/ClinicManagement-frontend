"use client";

import { getErrorMessage } from "@/lib/utils";
import { usePendingRequestsQuery } from "../api";
import type { PendingRequestsResult } from "../types";

const PAGE_SIZE = 50;

export function usePendingRequests(
  providerId: string | null,
  todayKey: string | null,
): PendingRequestsResult {
  const { data, error, isLoading, refetch } = usePendingRequestsQuery(
    providerId,
    todayKey,
  );
  const items = (data?.items ?? []).filter(
    (item) => item.status === "REQUESTED",
  );
  return {
    items,
    more: (data?.totalCount ?? 0) > PAGE_SIZE,
    error: error ? getErrorMessage(error) : null,
    loading: isLoading,
    reload: (): void => void refetch(),
  };
}
