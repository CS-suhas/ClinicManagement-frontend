import {
  AllergySeverity,
  AppointmentStatus,
  Gender,
  ProviderVerificationStatus,
} from "./model";

export * from "./error";
export * from "./model";
export type * from "./query";

import { ApiError } from "./error";

export const allergySeverityValues = Object.values(AllergySeverity);
export const appointmentStatusValues = Object.values(AppointmentStatus);
export const genderValues = Object.values(Gender);
export const providerVerificationStatusValues = Object.values(
  ProviderVerificationStatus,
);

function isStatus(...statuses: number[]): (e: unknown) => boolean {
  return (e: unknown): boolean =>
    e instanceof ApiError && statuses.includes(e.status);
}

export const isForbidden = isStatus(403);
export const isDenied = isStatus(403, 404);

export async function orNull<T>(
  read: () => Promise<T>,
  ignore: (e: unknown) => boolean = isDenied,
): Promise<T | null> {
  try {
    return await read();
  } catch (e) {
    if (ignore(e)) return null;
    throw e;
  }
}

export function newId(): string {
  return crypto.randomUUID();
}
