import type { ProviderResponse, Query } from "@/lib/api";
import { useGetProvider } from "@/lib/api/gen/providers/providers";

export function useMyProvider(
  providerId: string | null,
): Query<ProviderResponse> {
  const query = useGetProvider(providerId ?? "", {
    query: { enabled: providerId !== null },
  });
  return query;
}
