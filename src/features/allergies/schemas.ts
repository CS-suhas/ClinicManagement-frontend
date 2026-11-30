import { z } from "zod";
import type { AllergyTypeResponse } from "@/lib/api";
import { requiredText } from "@/lib/validation";

export type AllergyType = AllergyTypeResponse;

export const allergyTypeForm = z.object({
  name: requiredText("Allergy name"),
});
export type AllergyTypeForm = z.infer<typeof allergyTypeForm>;

export const allergyTypeDefaults: AllergyTypeForm = { name: "" };
