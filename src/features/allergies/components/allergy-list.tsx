"use client";

import { type JSX, useState } from "react";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { type Column, DataTable } from "@/components/data-table";
import { AllergyChip } from "@/components/glance/allergy-chip";
import { ListPage } from "@/components/list-page";
import { RowActions } from "@/components/row-actions";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { PAGE_SIZE } from "@/hooks/use-paged-list";
import { useAllergyTypeList, useDeleteAllergyType } from "../api";
import type { AllergyType } from "../schemas";
import { AllergyTypeFormDialog } from "./allergy-type-form-dialog";
import { AllergyUsagePanel } from "./allergy-usage-panel";

function inUseReason(allergy: AllergyType): string | undefined {
  const count = allergy.patientCount;
  if (count === 0) return undefined;
  return `In use by ${count} ${count === 1 ? "patient" : "patients"}`;
}

const columns: Column<AllergyType>[] = [
  {
    id: "name",
    header: "Name",
    sortValue: (a): string => a.name,
    cell: (a): JSX.Element => (
      <AllergyChip name={a.name} allergyId={a.id} showDot={false} />
    ),
  },
  {
    id: "patients",
    header: "Patients",
    align: "end",
    sortValue: (a): number => a.patientCount,
    cell: (a): number => a.patientCount,
  },
];

export function AllergyList(): JSX.Element {
  const list = useAllergyTypeList();
  const remove = useDeleteAllergyType();
  const [editing, setEditing] = useState<AllergyType | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<AllergyType | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  function openDelete(allergy: AllergyType): void {
    setDeleting(allergy);
    setDeleteOpen(true);
  }

  function openForm(allergy: AllergyType | null): void {
    setEditing(allergy);
    setFormOpen(true);
  }

  return (
    <>
      <ListPage
        title="Allergies"
        description="Catalogue of allergy types that can be recorded on patients."
        entity="allergy"
        entityPlural="allergies"
        list={list}
        pageSize={PAGE_SIZE}
        onCreate={(): void => openForm(null)}
        skeleton={<TableSkeleton columns={["chip", "number"]} expandable />}
      >
        <DataTable
          columns={columns}
          rows={list.rows}
          rowLabel={(a): string => a.name}
          rowActions={(a): JSX.Element => (
            <RowActions
              label={a.name}
              onEdit={(): void => openForm(a)}
              onDelete={(): void => openDelete(a)}
              deleteDisabledReason={inUseReason(a)}
            />
          )}
          expandable={{
            render: (a): JSX.Element => <AllergyUsagePanel allergy={a} />,
          }}
        />
      </ListPage>

      <AllergyTypeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        allergyType={editing}
      />
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={(): void => {
          if (deleting) remove.mutate({ id: deleting.id });
        }}
        title="Delete allergy?"
        description={`"${deleting?.name}" will be permanently removed. Allergies recorded on patients block deletion.`}
      />
    </>
  );
}
