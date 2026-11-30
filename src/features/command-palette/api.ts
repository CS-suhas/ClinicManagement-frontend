import { keepPreviousData } from "@tanstack/react-query";
import { useGlobalSearch as useGlobalSearchQuery } from "@/lib/api/gen/search/search";

export const useGlobalSearch = (q: string, enabled: boolean) =>
  useGlobalSearchQuery(
    { q, limit: "5" },
    { query: { enabled, placeholderData: keepPreviousData } },
  );
