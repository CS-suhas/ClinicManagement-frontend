"use client";

import { getErrorMessage } from "@/lib/errors";
import { usePendingRequestsQuery } from "../api";
import type { AppointmentListItem } from "../schemas";

const PAGE_SIZE = 50;

export type PendingRequestsResult = {
  items: AppointmentListItem[];
  more: boolean;
  error: string | null;
  loading: boolean;
  reload: () => void;
};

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
