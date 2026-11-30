import { z } from "zod";
import { genderValues } from "@/lib/api";
import { feeError, requiredText } from "@/lib/validation";

export { type PatientForm, patientForm } from "@/features/patients/schemas";

export const DoctorGender = z.enum([...genderValues, "NONE"]);
export type DoctorGender = z.infer<typeof DoctorGender>;

export const doctorForm = z.object({
  clinicId: z.string().min(1, "Clinic is required"),
  clinicName: z.string(),
  firstName: requiredText("First name"),
  lastName: requiredText("Last name"),
  specialty: requiredText("Specialty"),
  fee: z
    .string()
    .trim()
    .superRefine((fee, ctx) => {
      const message = fee === "" ? null : feeError(Number(fee));
      if (message) ctx.addIssue({ code: "custom", message });
    }),
  gender: DoctorGender,
});
export type DoctorForm = z.infer<typeof doctorForm>;
