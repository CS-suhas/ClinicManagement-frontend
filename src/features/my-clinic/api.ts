import {
  type getProvider,
  useGetProvider,
} from "@/lib/api/gen/providers/providers";

export function useMyProvider(
  providerId: string | null,
): ReturnType<typeof useGetProvider<Awaited<ReturnType<typeof getProvider>>>> {
  return useGetProvider(providerId ?? "", {
    query: { enabled: providerId !== null },
  });
}
