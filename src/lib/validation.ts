import { z } from "zod";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^[+()\-\s\d]{7,20}$/;
const FEE_LIMIT = 100_000_000;

export const requiredText = (label: string) =>
  z.string().trim().min(1, `${label} is required`);

export const requiredEmail = () =>
  requiredText("Email").regex(EMAIL_RE, "Invalid email");

export const requiredPhone = () =>
  requiredText("Phone number").regex(PHONE_RE, "Invalid phone number");

export const optionalPhone = () =>
  z
    .string()
    .trim()
    .refine(
      (value) => value === "" || PHONE_RE.test(value),
      "Invalid phone number",
    );

export const pastDate = (label: string) =>
  requiredText(label)
    .refine((value) => !Number.isNaN(Date.parse(value)), "Invalid date")
    .refine(
      (value) => new Date(value) <= new Date(),
      `${label} cannot be in the future`,
    );

export function feeError(fee: number): string | null {
  if (!Number.isFinite(fee) || fee < 0 || fee >= FEE_LIMIT)
    return "Fee must be 0 or more and less than 100,000,000";
  if (Math.abs(fee * 100 - Math.round(fee * 100)) > 1e-6)
    return "Fee can have at most 2 decimal places";
  return null;
}
