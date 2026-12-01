"use client";

import { type JSX, Suspense } from "react";
import { BookingAccessDialog } from "./booking-access-dialog";
import { BookingDetailsDialog } from "./booking-details-dialog";
import { BookingDialog } from "./booking-dialog";
import type { BookingGate } from "./use-booking-gate";

export function DoctorBookingDialogs({
  gate,
  returnTo = "/doctors",
}: {
  gate: BookingGate;
  returnTo?: string;
}): JSX.Element {
  const { booking, accessOpen, setAccessOpen, user } = gate;
  return (
    <>
      <Suspense>
        <BookingDialog
          doctor={booking.slotDoctor}
          settings={booking.settings}
          dateKey={booking.dateKey}
          onDateChange={booking.setDateKey}
          bookedStarts={booking.bookedStarts}
          onOpenChange={(open): void => {
            if (!open) booking.cancelSlotPicking();
          }}
          onContinue={booking.chooseSlot}
        />
      </Suspense>
      <BookingAccessDialog
        open={accessOpen}
        onOpenChange={setAccessOpen}
        displayName={user?.displayName ?? ""}
        canCreateProfile={user !== null && user.patient === null}
        returnTo={returnTo}
      />
      <BookingDetailsDialog
        choice={booking.choice}
        patient={booking.patient}
        patientError={booking.patientError}
        confirmed={booking.confirmed}
        submitting={booking.submitting}
        formError={booking.formError}
        onBack={booking.backToSlots}
        onSubmit={booking.confirm}
        onDone={booking.finish}
      />
    </>
  );
}
