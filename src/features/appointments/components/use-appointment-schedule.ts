"use client";

import { useMutation } from "@tanstack/react-query";
import { type Dispatch, type SetStateAction, useState } from "react";
import { newId } from "@/lib/api";
import { getErrorMessage } from "@/lib/errors";
import { APPOINTMENT_CHANGES } from "@/lib/query-client";
import {
  createAppointment,
  deleteAppointment,
  updateAppointment,
  useAppointmentRange,
  useAppointmentSettings,
  useProviders,
} from "../api";
import type {
  AppointmentInput,
  AppointmentListItem,
  AppointmentSettings,
  Provider,
} from "../schemas";
import type { AppointmentScope } from "../utils";
import type { DateRange } from "./appointment-range";

export type AppointmentSchedule = {
  settings: AppointmentSettings | undefined;
  providers: Provider[] | undefined;
  items: AppointmentListItem[] | undefined;
  error: string | null;
  retry: () => void;
  save: (
    input: AppointmentInput,
    editing: AppointmentListItem | null,
  ) => Promise<void>;
  remove: (item: AppointmentListItem) => void;
  form: {
    open: boolean;
    editing: AppointmentListItem | null;
    patientId: string | undefined;
    openCreate: (patientId?: string) => void;
    openEdit: (item: AppointmentListItem) => void;
    onOpenChange: (open: boolean) => void;
  };
  deleting: AppointmentListItem | null;
  setDeleting: Dispatch<SetStateAction<AppointmentListItem | null>>;
};

export function useAppointmentSchedule(
  range: DateRange | null,
  scope: AppointmentScope,
): AppointmentSchedule {
  const settings = useAppointmentSettings();
  const providers = useProviders(scope.mode === "all");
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

  const failure = settings.error ?? providers.error ?? items.error;

  function retry(): void {
    void settings.refetch();
    void providers.refetch();
    void items.refetch();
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
