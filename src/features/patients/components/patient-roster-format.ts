import { CLINIC_TIME_ZONE } from "@/lib/clinic-time";

export const formatTime = (iso: string) =>
  iso
    ? new Date(iso).toLocaleTimeString(undefined, {
        timeStyle: "short",
        timeZone: CLINIC_TIME_ZONE,
      })
    : "";

export const EMPTY_CELL = "—";
