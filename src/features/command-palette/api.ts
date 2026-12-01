import { keepPreviousData } from "@tanstack/react-query";
import type { Query, SearchResponse } from "@/lib/api";
import { useGlobalSearch as useGlobalSearchQuery } from "@/lib/api/gen/search/search";

export function useGlobalSearch(
  q: string,
  enabled: boolean,
): Query<SearchResponse> {
  const query = useGlobalSearchQuery(
    { q, limit: "5" },
    { query: { enabled, placeholderData: keepPreviousData } },
  );
  return query;
}
