"use client";

import { useMediaQuery } from "@/hooks/use-media-query";

export function useNarrowViewport(): boolean {
  return useMediaQuery("(max-width: 767px)");
}
