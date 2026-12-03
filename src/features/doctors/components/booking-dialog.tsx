"use client";

import { Cross2Icon, HomeIcon } from "@radix-ui/react-icons";
import { Button, Dialog, Flex, IconButton, Text } from "@radix-ui/themes";
import { type JSX, useMemo, useState } from "react";
import { ErrorCallout } from "@/components/error-callout";
import { useNow } from "@/hooks/use-now";
import { clinicDateKey } from "@/lib/datetime";
import type { AppointmentSettings } from "../schemas";
import type { DoctorProfile } from "../types";
import { DoctorAvatar } from "./doctor-avatar";
import { SlotPicker } from "./slot-picker";
import { buildSlots, upcomingDays } from "./time-slots";

const DAYS_AHEAD = 14;

export type BookingDialogProps = {
  doctor: DoctorProfile | null;
  settings: AppointmentSettings | undefined;
  settingsError: string | null;
  onRetrySettings: () => void;
  dateKey: string;
  onDateChange: (dateKey: string) => void;
  bookedStarts: string[] | undefined;
  busyError: string | null;
  onRetryBusy: () => void;
  onOpenChange: (open: boolean) => void;
  onContinue: (doctor: DoctorProfile, dateTime: string) => void;
};

export function BookingDialog({
  doctor,
  settings,
  settingsError,
  onRetrySettings,
  dateKey,
  onDateChange,
  bookedStarts,
  busyError,
  onRetryBusy,
  onOpenChange,
  onContinue,
}: BookingDialogProps): JSX.Element {
  const now = useNow();
  const todayKey = now === null ? null : clinicDateKey(now);
  const days = useMemo(
    () => (todayKey ? upcomingDays(DAYS_AHEAD, todayKey) : []),
    [todayKey],
  );
  const doctorId = doctor?.id;
  const [picked, setPicked] = useState<{ doctorId?: string; value: string }>({
    value: "",
  });
  const slot = picked.doctorId === doctorId ? picked.value : "";
  function setSlot(value: string): void {
    setPicked({ doctorId, value });
  }

  const slots = useMemo(
    () =>
      settings && bookedStarts && now !== null
        ? buildSlots(dateKey, settings, bookedStarts, now)
        : [],
    [dateKey, settings, bookedStarts, now],
  );
  const selected = slots.some(
    (s): boolean => s.value === slot && !s.unavailable,
  )
    ? slot
    : "";

  return (
    <Dialog.Root open={doctor !== null} onOpenChange={onOpenChange}>
      <Dialog.Content maxWidth="640px" aria-describedby={undefined}>
        <Flex justify="between" align="center" mb="4">
          <Dialog.Title mb="0">Pick a time slot</Dialog.Title>
          <Dialog.Close>
            <IconButton variant="ghost" color="gray" aria-label="Close">
              <Cross2Icon />
            </IconButton>
          </Dialog.Close>
        </Flex>

        {doctor && (
          <Flex
            align="center"
            gap="4"
            p="4"
            mb="4"
            className="rounded-xl"
            style={{ background: "var(--mp-paper)", color: "var(--mp-ink)" }}
          >
            <DoctorAvatar name={doctor.name} size={64} />
            <div>
              <Text as="p" size="4" weight="bold">
                {doctor.name}
              </Text>
              {doctor.clinicName && (
                <Flex align="center" gap="2">
                  <HomeIcon />
                  <Text size="3">{doctor.clinicName}</Text>
                </Flex>
              )}
              {doctor.location && (
                <Text as="p" size="2" style={{ color: "var(--mp-muted)" }}>
                  {doctor.location}
                </Text>
              )}
            </div>
          </Flex>
        )}

        {settings && now !== null ? (
          <SlotPicker
            days={days}
            dateKey={dateKey}
            onDateChange={(key): void => {
              onDateChange(key);
              setSlot("");
            }}
            slots={slots}
            selected={selected}
            onSelect={setSlot}
            placeholder={
              bookedStarts ? undefined : busyError ? (
                <ErrorCallout message={busyError} onRetry={onRetryBusy} />
              ) : (
                <Text as="p" size="2" color="gray">
                  Loading available times…
                </Text>
              )
            }
          />
        ) : settingsError ? (
          <ErrorCallout message={settingsError} onRetry={onRetrySettings} />
        ) : (
          <Text as="p" size="2" color="gray">
            Loading available times…
          </Text>
        )}

        <Flex justify="end" gap="3" mt="4">
          <Dialog.Close>
            <Button variant="outline" color="gray" highContrast>
              Cancel
            </Button>
          </Dialog.Close>
          <Button
            color="teal"
            disabled={!selected || !doctor}
            onClick={(): void => {
              if (doctor && selected) onContinue(doctor, selected);
            }}
          >
            Continue
          </Button>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}
