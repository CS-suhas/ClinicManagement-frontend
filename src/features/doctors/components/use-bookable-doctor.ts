"use client";

import { useQuery } from "@tanstack/react-query";
import { orNull } from "@/lib/api";
import { getProvider } from "@/lib/api/gen/providers/providers";
import { resourceKey } from "@/lib/query-client";
import { getErrorMessage } from "@/lib/utils";
import type { BookableDoctorResult, DoctorProfile } from "../types";
import { toDoctorProfile } from "./doctor-profile";

export async function findBookableDoctor(
  providerId: string,
): Promise<DoctorProfile | null> {
  const provider = await orNull(() => getProvider(providerId));
  return provider?.verificationStatus === "VERIFIED"
    ? toDoctorProfile(provider, undefined)
    : null;
}

export function useBookableDoctor(providerId: string): BookableDoctorResult {
  const query = useQuery({
    queryKey: resourceKey("providers", providerId, "bookable"),
    queryFn: () => findBookableDoctor(providerId),
  });
  return {
    data: query.data,
    loading: query.isPending,
    error: query.error ? getErrorMessage(query.error) : null,
    reload: (): void => void query.refetch(),
  };
}
