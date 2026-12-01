"use client";

import { Button, Flex, Text } from "@radix-ui/themes";
import type { JSX } from "react";
import { Chip } from "@/components/ui/chip";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { RelativeTime } from "@/components/ui/relative-time";
import { useAuth } from "@/features/auth/auth-provider";
import { useProviderDecisions } from "@/features/providers/components/use-provider-decisions";
import { getErrorMessage } from "@/lib/errors";
import { formatFee } from "@/lib/format";
import { useDoctorGlance } from "./api";
import {
  GlanceAction,
  GlanceError,
  GlanceFooter,
  GlanceHeader,
  GlancePopover,
  GlanceSection,
  GlanceSkeleton,
} from "./glance-popover";
import { StatusPill } from "./status-chip";
import { fullName } from "./utils";

export type DoctorChipProps = {
  provider: {
    id: string;
    firstName: string;
    lastName: string;
    specialty?: string;
    clinicId?: string;
    clinicName?: string | null;
    fee?: number | null;
  };
  showSpecialty?: boolean;
  variant?: "chip" | "inline";
};

export function doctorShortName(provider: {
  firstName: string;
  lastName: string;
}): string {
  const initial = provider.firstName.trim().charAt(0);
  return initial
    ? `Dr. ${initial}. ${provider.lastName.trim()}`
    : `Dr. ${provider.lastName.trim()}`;
}

export function DoctorChip({
  provider,
  showSpecialty = false,
  variant = "chip",
}: DoctorChipProps): JSX.Element {
  const short = doctorShortName(provider);
  const full = fullName(provider);
  const specialtySuffix =
    showSpecialty && provider.specialty ? ` · ${provider.specialty}` : "";
  return (
    <GlancePopover
      label={`${full}, show details`}
      width={320}
      trigger={
        <Chip
          variant={variant}
          leading={<PersonAvatar name={full} size={18} />}
        >
          {short}
          {specialtySuffix}
        </Chip>
      }
    >
      {({ open }): JSX.Element => (
        <DoctorCard provider={provider} open={open} />
      )}
    </GlancePopover>
  );
}

function DoctorCard({
  provider,
  open,
}: {
  provider: DoctorChipProps["provider"];
  open: boolean;
}): JSX.Element {
  const { user } = useAuth();
  const { decide, deciding } = useProviderDecisions();
  const summaryState = useDoctorGlance(provider.id, open);
  const summary = summaryState.data;
  const details = summary?.provider ?? null;
  const full = fullName(provider);
  const status = details?.verificationStatus;
  const fee = details?.fee ?? provider.fee;
  const clinicName = summary?.clinic?.name ?? provider.clinicName ?? null;
  const isAdmin = !!user?.roles.includes("admin");
  const slots = summary?.todaySlots ?? null;
  const loadPercent =
    slots && slots.total > 0
      ? Math.min(100, Math.round((slots.busy / slots.total) * 100))
      : 0;

  return (
    <>
      <GlanceHeader
        avatar={<PersonAvatar name={full} size={44} />}
        title={`Dr. ${provider.firstName} ${provider.lastName}`}
        subtitle={provider.specialty}
      />

      <GlanceSection>
        <Flex direction="column" gap="2">
          {status && <StatusPill kind="verification" status={status} />}
          {clinicName && (
            <Text size="2" style={{ color: "var(--mp-ink)" }}>
              {clinicName}
            </Text>
          )}
          {fee !== undefined && (
            <Text size="2" style={{ color: "var(--mp-ink)" }}>
              Fee {formatFee(fee)}
            </Text>
          )}
        </Flex>
      </GlanceSection>

      {summaryState.isError && !summary && (
        <GlanceSection>
          <GlanceError
            message={getErrorMessage(summaryState.error)}
            onRetry={(): void => void summaryState.refetch()}
          />
        </GlanceSection>
      )}
      {summaryState.isLoading && !summary && (
        <GlanceSection>
          <GlanceSkeleton rows={2} />
        </GlanceSection>
      )}

      {summary && (summary.nextAvailableStart || slots) && (
        <GlanceSection title="Availability">
          <Flex direction="column" gap="2">
            {summary.nextAvailableStart ? (
              <Text size="2" style={{ color: "var(--mp-ink)" }}>
                Next free: <RelativeTime iso={summary.nextAvailableStart} />
              </Text>
            ) : (
              slots && (
                <Text size="2" style={{ color: "var(--mp-muted)" }}>
                  No free slots this week
                </Text>
              )
            )}
            {slots && (
              <div>
                <Text size="1" style={{ color: "var(--mp-muted)" }}>
                  Today {slots.busy} of {slots.total} slots booked
                </Text>
                <div
                  className="mt-1 h-1 w-full overflow-hidden rounded-full"
                  style={{ background: "var(--mp-paper-deep)" }}
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${loadPercent}%`,
                      background: "var(--mp-primary)",
                    }}
                  />
                </div>
              </div>
            )}
          </Flex>
        </GlanceSection>
      )}

      {summary &&
        (summary.todayAppointmentCount !== null ||
          summary.patientCount !== null) && (
          <GlanceSection>
            <Text size="2" style={{ color: "var(--mp-ink)" }}>
              {summary.todayAppointmentCount !== null &&
                `${summary.todayAppointmentCount} appointment${summary.todayAppointmentCount === 1 ? "" : "s"} today`}
              {summary.todayAppointmentCount !== null &&
                summary.patientCount !== null &&
                " · "}
              {summary.patientCount !== null &&
                `${summary.patientCount} patient${summary.patientCount === 1 ? "" : "s"}`}
            </Text>
          </GlanceSection>
        )}

      <GlanceFooter>
        <GlanceAction href={`/doctors/${provider.id}?book=1`} primary>
          Book
        </GlanceAction>
        <GlanceAction href={`/doctors/${provider.id}`}>
          View doctor
        </GlanceAction>
        {isAdmin && status === "PENDING" && (
          <>
            <Button
              size="2"
              color="teal"
              loading={deciding}
              onClick={(): void => void decide(provider, "verify")}
            >
              Verify
            </Button>
            <Button
              size="2"
              color="red"
              variant="soft"
              disabled={deciding}
              onClick={(): void => void decide(provider, "reject")}
            >
              Reject
            </Button>
          </>
        )}
      </GlanceFooter>
    </>
  );
}
