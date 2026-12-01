"use client";

import type { JSX } from "react";
import { FormDialog, TextInput } from "@/components/form";
import { useSaveClinic } from "../api";
import { type Clinic, clinicDefaults, clinicForm } from "../schemas";

export function ClinicFormDialog({
  open,
  onOpenChange,
  clinic,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clinic: Clinic | null;
}): JSX.Element {
  const save = useSaveClinic();

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      noun="clinic"
      entity={clinic}
      defaults={clinicDefaults}
      schema={clinicForm}
      onSubmit={(values): ReturnType<typeof save> => save(clinic?.id, values)}
    >
      <TextInput name="name" label="Name" />
      <TextInput name="address" label="Location (optional)" />
      <TextInput
        name="phoneNumber"
        label="Phone number (optional)"
        type="tel"
      />
    </FormDialog>
  );
}
