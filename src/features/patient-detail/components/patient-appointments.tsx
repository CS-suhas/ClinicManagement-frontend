"use client";

import { Text } from "@radix-ui/themes";
import type { JSX } from "react";
import { AsyncContent } from "@/components/async-content";
import { type Column, DataTable } from "@/components/data-table";
import { StatusChip } from "@/components/glance";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import type { AppointmentListItem } from "@/features/patients/schemas";
import { formatDateTime } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/utils";
import { usePatientAppointments } from "../api";

export function PatientAppointments({
  patientId,
  scopeProviderId,
}: {
  patientId: string;
  scopeProviderId: string | null;
}): JSX.Element {
  const list = usePatientAppointments(patientId, scopeProviderId);

  const columns: Column<AppointmentListItem>[] = [
    {
      header: "When",
      cell: (a) => (
        <Text size="2" style={{ color: "var(--mp-ink)" }}>
          {formatDateTime(a.appointmentDateTime)}
        </Text>
      ),
    },
    {
      header: "Doctor",
      cell: (a) => a.providerName,
      hideBelow: "sm",
    },
    {
      header: "Reason",
      cell: (a) => a.reasonForVisit ?? "—",
      hideBelow: "md",
    },
    {
      header: "Status",
      cell: (a) => (
        <StatusChip kind="appointment" status={a.status} interactive={false} />
      ),
    },
  ];

  return (
    <AsyncContent
      loading={list.isPending}
      error={list.error ? getErrorMessage(list.error) : null}
      isEmpty={(list.data ?? []).length === 0}
      onRetry={(): void => void list.refetch()}
      skeleton={
        <TableSkeleton columns={["text", "chip", "text", "short"]} rows={4} />
      }
      empty={
        <EmptyState
          title="No appointments yet"
          description="Visits booked with this patient show up here."
        />
      }
    >
      <DataTable
        columns={columns}
        rows={list.data ?? []}
        rowLabel={(a): string => formatDateTime(a.appointmentDateTime)}
        caption="Appointments"
      />
    </AsyncContent>
  );
}
