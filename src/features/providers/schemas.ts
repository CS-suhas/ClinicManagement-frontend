import { z } from "zod";
import { genderValues, type Schemas } from "@/lib/api";
import { feeError, requiredText } from "@/lib/validation";

export type Provider = Schemas["ProviderResponse"];

export type ProviderGender = Schemas["Gender"];

export const providerGenderLabels: Record<ProviderGender, string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
};

export const providerForm = z.object({
  clinicId: z.string().min(1, "Clinic is required"),
  firstName: requiredText("First name"),
  lastName: requiredText("Last name"),
  specialty: requiredText("Specialty"),
  fee: z
    .number()
    .nullable()
    .superRefine((fee, ctx) => {
      const message = fee === null ? null : feeError(fee);
      if (message) ctx.addIssue({ code: "custom", message });
    }),
  gender: z.enum(genderValues).nullable(),
});
export type ProviderForm = z.infer<typeof providerForm>;

export const providerDefaults: ProviderForm = {
  clinicId: "",
  firstName: "",
  lastName: "",
  specialty: "",
  fee: null,
  gender: null,
};
