"use client";

import { type JSX, Suspense } from "react";
import type { BookingGate } from "../types";
import { BookingAccessDialog } from "./booking-access-dialog";
import { BookingDetailsDialog } from "./booking-details-dialog";
import { BookingDialog } from "./booking-dialog";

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
          settingsError={booking.settingsError}
          onRetrySettings={booking.retrySettings}
          dateKey={booking.dateKey}
          onDateChange={booking.setDateKey}
          bookedStarts={booking.bookedStarts}
          busyError={booking.busyError}
          onRetryBusy={booking.retryBusy}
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
        reasonForVisit={booking.reasonForVisit}
        onReasonChange={booking.setReasonForVisit}
        onBack={booking.backToSlots}
        onSubmit={booking.confirm}
        onDone={booking.finish}
      />
    </>
  );
}
