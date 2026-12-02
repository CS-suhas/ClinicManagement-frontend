import { z } from "zod";
import { clinicDateKey } from "@/lib/datetime";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^[+()\-\s\d]{7,20}$/;
const FEE_LIMIT = 100_000_000;

export function requiredText(label: string): z.ZodString {
  return z.string().trim().min(1, `${label} is required`);
}

export function requiredEmail(): z.ZodString {
  return requiredText("Email").regex(EMAIL_RE, "Invalid email");
}

export function requiredPhone(): z.ZodString {
  return requiredText("Phone number").regex(PHONE_RE, "Invalid phone number");
}

export function optionalPhone(): z.ZodString {
  return z
    .string()
    .trim()
    .refine(
      (value) => value === "" || PHONE_RE.test(value),
      "Invalid phone number",
    );
}

function dateKeyOf(value: string): string {
  const match = /^\d{4}-\d{2}-\d{2}/.exec(value);
  if (match) return match[0];
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? "" : clinicDateKey(ms);
}

export function pastDate(label: string): z.ZodString {
  return requiredText(label)
    .refine((value) => !Number.isNaN(Date.parse(value)), "Invalid date")
    .refine(
      (value) => dateKeyOf(value) <= clinicDateKey(Date.now()),
      `${label} cannot be in the future`,
    );
}

export function feeError(fee: number): string | null {
  if (!Number.isFinite(fee) || fee < 0 || fee >= FEE_LIMIT)
    return "Fee must be 0 or more and less than 100,000,000";
  if (Math.abs(fee * 100 - Math.round(fee * 100)) > 1e-6)
    return "Fee can have at most 2 decimal places";
  return null;
}
