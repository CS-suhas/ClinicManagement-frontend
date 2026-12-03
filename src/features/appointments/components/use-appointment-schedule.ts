"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { newId } from "@/lib/api";
import { APPOINTMENT_CHANGES } from "@/lib/query-client";
import { getErrorMessage } from "@/lib/utils";
import {
  createAppointment,
  deleteAppointment,
  updateAppointment,
  useAppointmentRange,
  useAppointmentSettings,
  useProviders,
} from "../api";
import type { AppointmentInput, AppointmentListItem } from "../schemas";
import type {
  AppointmentSchedule,
  AppointmentScope,
  DateRange,
} from "../types";

export function useAppointmentSchedule(
  range: DateRange | null,
  scope: AppointmentScope,
): AppointmentSchedule {
  const settings = useAppointmentSettings();
  const providersEnabled = scope.mode === "all";
  const providers = useProviders(providersEnabled);
  const items = useAppointmentRange(range, scope);
  const [form, setForm] = useState<{
    open: boolean;
    editing: AppointmentListItem | null;
    patientId?: string;
  }>({ open: false, editing: null });
  const [deleting, setDeleting] = useState<AppointmentListItem | null>(null);

  const saveMutation = useMutation({
    meta: { invalidates: APPOINTMENT_CHANGES },
    mutationFn: async ({
      input,
      editing,
    }: {
      input: AppointmentInput;
      editing: AppointmentListItem | null;
    }) => {
      if (editing) await updateAppointment(editing.id, input);
      else await createAppointment(newId(), input);
    },
  });

  const removeMutation = useMutation({
    meta: {
      invalidates: APPOINTMENT_CHANGES,
      error: "Could not delete appointment",
    },
    mutationFn: (item: AppointmentListItem) => deleteAppointment(item.id),
  });

  function save(
    input: AppointmentInput,
    editing: AppointmentListItem | null,
  ): Promise<void> {
    return saveMutation.mutateAsync({ input, editing });
  }

  function remove(item: AppointmentListItem): void {
    removeMutation.mutate(item);
  }

  const failure =
    settings.error ??
    (providersEnabled ? providers.error : null) ??
    items.error;

  function retry(): void {
    if (settings.isError) void settings.refetch();
    if (providersEnabled && providers.isError) void providers.refetch();
    if (range !== null && items.isError) void items.refetch();
  }

  return {
    settings: settings.data,
    providers: providers.data,
    items: items.data,
    error: failure ? getErrorMessage(failure) : null,
    retry,
    save,
    remove,
    form: {
      open: form.open,
      editing: form.editing,
      patientId: form.patientId,
      openCreate: (patientId?: string): void =>
        setForm({ open: true, editing: null, patientId }),
      openEdit: (item: AppointmentListItem): void =>
        setForm({ open: true, editing: item }),
      onOpenChange: (open: boolean): void =>
        setForm((current) => ({ ...current, open })),
    },
    deleting,
    setDeleting,
  };
}
