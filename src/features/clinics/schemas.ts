import { z } from "zod";
import type { Schemas } from "@/lib/api";
import { optionalPhone, requiredText } from "@/lib/validation";

export type Clinic = Schemas["ClinicListItemResponse"];

export const clinicForm = z.object({
  name: requiredText("Name"),
  address: z.string().transform((value) => value || null),
  phoneNumber: optionalPhone(),
});
export type ClinicForm = z.infer<typeof clinicForm>;

export const clinicDefaults: z.input<typeof clinicForm> = {
  name: "",
  address: "",
  phoneNumber: "",
};
