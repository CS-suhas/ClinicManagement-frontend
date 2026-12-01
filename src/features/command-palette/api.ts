import { keepPreviousData, type UseQueryResult } from "@tanstack/react-query";
import {
  type globalSearch,
  useGlobalSearch as useGlobalSearchQuery,
} from "@/lib/api/gen/search/search";

export function useGlobalSearch(
  q: string,
  enabled: boolean,
): UseQueryResult<
  Awaited<ReturnType<typeof globalSearch>> | undefined,
  Error | null
> {
  return useGlobalSearchQuery(
    { q, limit: "5" },
    { query: { enabled, placeholderData: keepPreviousData } },
  );
}
