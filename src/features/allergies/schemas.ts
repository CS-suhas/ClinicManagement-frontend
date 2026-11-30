import { z } from "zod";
import type { Schemas } from "@/lib/api";
import { requiredText } from "@/lib/validation";

export type AllergyType = Schemas["AllergyTypeResponse"];

export const allergyTypeForm = z.object({
  name: requiredText("Allergy name"),
});
export type AllergyTypeForm = z.infer<typeof allergyTypeForm>;

export const allergyTypeDefaults: AllergyTypeForm = { name: "" };
