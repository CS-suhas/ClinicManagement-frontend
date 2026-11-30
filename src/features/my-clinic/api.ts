import { useGetProvider } from "@/lib/api/gen/providers/providers";

export const useMyProvider = (providerId: string | null) =>
  useGetProvider(providerId ?? "", {
    query: { enabled: providerId !== null },
  });
