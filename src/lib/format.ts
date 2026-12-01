import { CLINIC_TIME_ZONE, clinicWallClock } from "./clinic-time";

export function formatDate(iso: string): string {
  return iso
    ? new Date(iso).toLocaleDateString(undefined, {
        dateStyle: "medium",
        timeZone: CLINIC_TIME_ZONE,
      })
    : "";
}

export function formatDateTime(iso: string): string {
  return iso
    ? new Date(iso).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: CLINIC_TIME_ZONE,
      })
    : "";
}

export function toDateTimeLocal(iso: string): string {
  return iso ? clinicWallClock(Date.parse(iso)) : "";
}

export const FEE_CURRENCY = "LKR";

export function formatFee(fee: number | null | undefined): string {
  if (fee == null) return "—";
  return `${FEE_CURRENCY} ${fee.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatFeeShort(fee: number): string {
  return `${FEE_CURRENCY} ${fee.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}
