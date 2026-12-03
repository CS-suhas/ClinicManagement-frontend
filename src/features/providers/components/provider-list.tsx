"use client";

import { Button, Flex, Text } from "@radix-ui/themes";
import { type JSX, useState } from "react";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { type Column, DataTable } from "@/components/data-table";
import { ErrorCallout } from "@/components/error-callout";
import { ALL_FILTER, FilterSelect } from "@/components/filter-select";
import { ClinicChip } from "@/components/glance/clinic-chip";
import { DoctorChip } from "@/components/glance/doctor-chip";
import { StatusPill } from "@/components/glance/status-chip";
import { ListPage } from "@/components/list-page";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { useAllClinics } from "@/features/clinics/api";
import { PAGE_SIZE } from "@/hooks/use-paged-list";
import { formatFee } from "@/lib/money";
import { getErrorMessage } from "@/lib/utils";
import { useDeleteProvider, useProviderList } from "../api";
import { type Provider, providerGenderLabels } from "../schemas";
import type { Decision } from "../types";
import { providerFullName } from "../utils";
import { ProviderDetails } from "./provider-details";
import { ProviderFormDialog } from "./provider-form-dialog";
import { useProviderDecisions } from "./use-provider-decisions";

const DECISION_TITLE_VERB: Record<Decision, string> = {
  verify: "Verify",
  reject: "Reject",
};

export function ProviderList(): JSX.Element {
  const { user } = useAuth();
  const isAdmin = !!user?.roles.includes("admin");
  const [clinicFilter, setClinicFilter] = useState<string>(ALL_FILTER);
  const [bulk, setBulk] = useState<{
    decision: Decision;
    targets: Provider[];
    clear: () => void;
  } | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    editing: Provider | null;
  }>({ open: false, editing: null });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleting, setDeleting] = useState<Provider | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const list = useProviderList(clinicFilter);
  const clinics = useAllClinics();
  const remove = useDeleteProvider();
  const { decide, decidingId, bulk: bulkDecision } = useProviderDecisions();

  const clinicItems = clinics.data ?? [];
  const clinicById = new Map(clinicItems.map((c) => [c.id, c]));
  const hasFilters = list.query !== "" || clinicFilter !== ALL_FILTER;
  function clearClinicFilter(): void {
    setClinicFilter(ALL_FILTER);
    list.setPage(1);
  }

  const columns: Column<Provider>[] = [
    {
      id: "name",
      header: "Name",
      sortValue: providerFullName,
      cell: (p) => (
        <DoctorChip
          provider={{
            ...p,
            clinicName: clinicById.get(p.clinicId)?.name ?? null,
          }}
        />
      ),
    },
    {
      id: "specialty",
      header: "Specialty",
      hideBelow: "md",
      sortValue: (p) => p.specialty,
      cell: (p) => <Text size="2">{p.specialty}</Text>,
    },
    {
      id: "clinic",
      header: "Clinic",
      cell: (p) => {
        const clinic = clinicById.get(p.clinicId);
        return clinic ? (
          <ClinicChip
            clinic={{ id: clinic.id, name: clinic.name }}
            variant="inline"
          />
        ) : (
          <Text size="2" style={{ color: "var(--mp-muted)" }}>
            —
          </Text>
        );
      },
    },
    {
      id: "verification",
      header: "Verification",
      cell: (p) => (
        <Flex align="center" gap="2" wrap="wrap">
          {p.verificationStatus ? (
            <StatusPill kind="verification" status={p.verificationStatus} />
          ) : (
            <Text size="2" style={{ color: "var(--mp-muted)" }}>
              —
            </Text>
          )}
          {isAdmin && p.verificationStatus === "PENDING" && (
            <>
              <Button
                size="1"
                color="teal"
                disabled={decidingId === p.id}
                onClick={() => decide(p, "verify")}
              >
                Verify
              </Button>
              <Button
                size="1"
                variant="soft"
                color="red"
                disabled={decidingId === p.id}
                onClick={() => decide(p, "reject")}
              >
                Reject
              </Button>
            </>
          )}
        </Flex>
      ),
    },
    {
      id: "fee",
      header: "Fee",
      align: "end",
      sortValue: (p) => p.fee ?? null,
      cell: (p) => <span className="tabular-nums">{formatFee(p.fee)}</span>,
    },
    {
      id: "gender",
      header: "Gender",
      hideBelow: "md",
      cell: (p) => (p.gender ? providerGenderLabels[p.gender] : "—"),
    },
  ];

  function openBulk(next: {
    decision: Decision;
    targets: Provider[];
    clear: () => void;
  }): void {
    setBulk(next);
    setBulkOpen(true);
  }

  function openDelete(provider: Provider): void {
    setDeleting(provider);
    setDeleteOpen(true);
  }

  async function confirmBulk(): Promise<void> {
    if (!bulk) return;
    await bulkDecision.mutateAsync({
      decision: bulk.decision,
      targets: bulk.targets,
    });
    setBulkOpen(false);
    bulk.clear();
  }

  const bulkCount = bulk?.targets.length ?? 0;
  const bulkPlural = bulkCount === 1 ? "" : "s";

  return (
    <>
      <ListPage
        title="Providers"
        description="Clinicians who see patients at a clinic."
        entity="provider"
        entityPlural="providers"
        list={list}
        pageSize={PAGE_SIZE}
        onCreate={(): void => setFormState({ open: true, editing: null })}
        createDisabled={clinics.isPending || !clinics.data}
        emptyText={
          hasFilters
            ? "Try a different search or clear the filters."
            : "Add a provider to start booking visits."
        }
        activeFilters={
          clinicFilter === ALL_FILTER
            ? []
            : [
                {
                  id: "clinic",
                  label: clinicById.get(clinicFilter)?.name ?? "Clinic",
                  onRemove: clearClinicFilter,
                },
              ]
        }
        onClearFilters={clearClinicFilter}
        banner={
          clinics.isError && (
            <Flex mb="3">
              <ErrorCallout
                message={getErrorMessage(clinics.error)}
                onRetry={(): void => void clinics.refetch()}
              />
            </Flex>
          )
        }
        filters={
          <FilterSelect
            label="Filter by clinic"
            allLabel="All clinics"
            value={clinicFilter}
            options={clinicItems.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(value): void => {
              setClinicFilter(value);
              list.setPage(1);
            }}
          />
        }
        skeleton={
          <TableSkeleton
            columns={["chip", "text", "chip", "chip", "number", "text"]}
            selectable={isAdmin}
            expandable={isAdmin}
          />
        }
      >
        <DataTable
          columns={columns}
          rows={list.rows}
          rowLabel={providerFullName}
          onEdit={(p): void => setFormState({ open: true, editing: p })}
          onDelete={openDelete}
          expandable={
            isAdmin
              ? {
                  render: (p): JSX.Element => <ProviderDetails provider={p} />,
                }
              : undefined
          }
          selection={
            isAdmin
              ? {
                  bulkActions: (selected, clear): JSX.Element => {
                    const pending = selected.filter(
                      (p) => p.verificationStatus === "PENDING",
                    );
                    return (
                      <Flex gap="2" wrap="wrap">
                        <Button
                          size="1"
                          color="teal"
                          disabled={pending.length === 0}
                          onClick={(): void =>
                            openBulk({
                              decision: "verify",
                              targets: pending,
                              clear,
                            })
                          }
                        >
                          Verify {pending.length} pending
                        </Button>
                        <Button
                          size="1"
                          variant="soft"
                          color="red"
                          disabled={pending.length === 0}
                          onClick={(): void =>
                            openBulk({
                              decision: "reject",
                              targets: pending,
                              clear,
                            })
                          }
                        >
                          Reject pending
                        </Button>
                      </Flex>
                    );
                  },
                  isSelectable: (p): boolean =>
                    p.verificationStatus === "PENDING",
                  disabledReason: (): string =>
                    "Only pending doctors can be decided",
                }
              : undefined
          }
        />
      </ListPage>

      <ProviderFormDialog
        open={formState.open}
        onOpenChange={(open): void => setFormState((s) => ({ ...s, open }))}
        provider={formState.editing}
        clinics={clinicItems}
      />
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={(): void => {
          if (deleting) remove.mutate({ id: deleting.id });
          setDeleteOpen(false);
        }}
        title="Delete provider?"
        description={`"${deleting ? providerFullName(deleting) : ""}" will be permanently removed.`}
      />
      <ConfirmActionDialog
        open={bulkOpen}
        onOpenChange={(open): void => {
          if (!open && !bulkDecision.isPending) setBulkOpen(false);
        }}
        busy={bulkDecision.isPending}
        title={`${DECISION_TITLE_VERB[bulk?.decision ?? "reject"]} ${bulkCount} doctor${bulkPlural}?`}
        description={
          <Flex direction="column" gap="2">
            <Text size="2">Only pending applications are affected.</Text>
            <ul className="list-disc pl-5 text-[13px]">
              {bulk?.targets.map((p) => (
                <li key={p.id}>{providerFullName(p)}</li>
              ))}
            </ul>
          </Flex>
        }
        confirmLabel={bulk?.decision === "verify" ? "Verify" : "Reject"}
        confirmColor={bulk?.decision === "verify" ? "teal" : "red"}
        onConfirm={(): void => void confirmBulk()}
      />
    </>
  );
}
