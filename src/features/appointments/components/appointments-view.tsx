"use client";

import { Button, Flex, Spinner, Text } from "@radix-ui/themes";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type JSX,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { ErrorCallout } from "@/components/error-callout";
import { PageHeader } from "@/components/ui/page-header";
import { severityLevel } from "@/components/ui/severity";
import { Surface } from "@/components/ui/surface";
import { useAuth } from "@/features/auth/auth-provider";
import { canBookOnline } from "@/features/auth/permissions";
import { useAllClinics } from "@/features/clinics/api";
import { DoctorBookingDialogs } from "@/features/doctors/components/doctor-booking-dialogs";
import { DoctorPickerDialog } from "@/features/doctors/components/doctor-picker-dialog";
import { findBookableDoctor } from "@/features/doctors/components/use-bookable-doctor";
import { useBookingGate } from "@/features/doctors/components/use-booking-gate";
import type { DoctorProfile } from "@/features/doctors/types";
import { useNow } from "@/hooks/use-now";
import { appointmentStatusValues } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import { isOneOf } from "@/lib/utils";
import type { AppointmentAction, AppointmentListItem } from "../schemas";
import type {
  AppointmentScope,
  AppointmentView,
  DateRange,
  PendingAction,
  RangeMode,
  StatusFilter,
} from "../types";
import {
  appointmentActionsFor,
  appointmentScopeFor,
  canManageAppointments,
  fullName,
} from "../utils";
import { AppointmentFormDialog } from "./appointment-form-dialog";
import { timeSpan } from "./appointment-parts";
import {
  dayHeading,
  monthGridDays,
  monthLabel,
  rangeFor,
  shiftDate,
  weekDays,
  weekLabel,
} from "./appointment-range";
import {
  ALL_STATUSES,
  AppointmentToolbar,
  viewOptions,
} from "./appointment-toolbar";
import { DayAgenda } from "./day-agenda";
import { DayCalendar } from "./day-calendar";
import { MonthCalendar } from "./month-calendar";
import { PendingRequestsInbox } from "./pending-requests-inbox";
import { buildColumns } from "./schedule-columns";
import {
  clinicWindow,
  clock24,
  dateKeyOf,
  dayLabel,
  minutesOfDay,
  toDateKey,
} from "./schedule-time";
import {
  ACTION_LABEL,
  ACTION_QUESTION,
  useAppointmentActions,
} from "./use-appointment-actions";
import { useAppointmentSchedule } from "./use-appointment-schedule";
import { useNarrowViewport } from "./use-narrow-viewport";
import { usePendingRequests } from "./use-pending-requests";
import { WeekCalendar } from "./week-calendar";
import { WeekStrip } from "./week-strip";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const BOOK_RETURN = "/appointments?book=1";

type BookRequest =
  | { kind: "picker" }
  | { kind: "doctor"; providerId: string }
  | { kind: "create"; patientId: string };

export function AppointmentsView(): JSX.Element {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const gate = useBookingGate();
  const narrow = useNarrowViewport();
  const now = useNow();
  const todayKey = now === null ? null : toDateKey(now);

  const baseScope = useMemo(() => appointmentScopeFor(user), [user]);
  const role =
    baseScope.mode === "patient"
      ? "patient"
      : baseScope.mode === "provider"
        ? "doctor"
        : "staff";
  const isPatient = role === "patient";
  const isDoctor = role === "doctor";
  const canBook = isPatient && canBookOnline(user);

  const [clinicChoice, setClinicChoice] = useState<string | null>(null);
  const manyClinics =
    baseScope.mode === "clinic" && baseScope.clinicIds.length > 1;
  const clinics = useAllClinics(manyClinics);
  const scope: AppointmentScope = useMemo(
    () =>
      baseScope.mode === "clinic" &&
      clinicChoice !== null &&
      baseScope.clinicIds.includes(clinicChoice)
        ? { ...baseScope, clinicId: clinicChoice }
        : baseScope,
    [baseScope, clinicChoice],
  );
  const canWrite = canManageAppointments(scope);

  const urlView = searchParams.get("view");
  const urlDate = searchParams.get("date");
  const urlStatus = searchParams.get("status");
  const statusFilter: StatusFilter = isOneOf(appointmentStatusValues, urlStatus)
    ? urlStatus
    : ALL_STATUSES;

  function updateParams(changes: Record<string, string | null>): void {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    router.replace(query ? `/appointments?${query}` : "/appointments", {
      scroll: false,
    });
  }

  const options = viewOptions(role);
  const defaultView: AppointmentView = isPatient ? "month" : "day";
  const requestedView = options.some((option) => option.value === urlView)
    ? (urlView as AppointmentView)
    : defaultView;
  const view: AppointmentView = narrow
    ? isPatient
      ? "month"
      : "list"
    : requestedView;
  const selectedDate =
    urlDate && DATE_PATTERN.test(urlDate) ? urlDate : todayKey;
  const rangeMode: RangeMode =
    view === "month" || (view === "list" && isPatient)
      ? "month"
      : view === "week"
        ? "week"
        : "day";
  const range: DateRange | null =
    todayKey !== null && selectedDate !== null
      ? rangeFor(rangeMode, selectedDate)
      : null;

  const schedule = useAppointmentSchedule(range, scope);
  const items = schedule.items ?? [];
  const settings = schedule.settings;
  const duration = settings?.appointmentDurationMinutes ?? 20;
  const inbox = usePendingRequests(
    isDoctor && scope.mode === "provider" ? scope.providerId : null,
    todayKey,
  );

  const [providerFilter, setProviderFilter] = useState("all");
  const providers = useMemo(
    () =>
      [...(schedule.providers ?? [])].sort((a, b) =>
        fullName(a).localeCompare(fullName(b)),
      ),
    [schedule.providers],
  );
  const toneOrder = providers.map((provider) => provider.id);
  const filterId =
    scope.mode === "all" && providerFilter !== "all" ? providerFilter : null;
  const visibleItems = items.filter(
    (item) =>
      (statusFilter === ALL_STATUSES || item.status === statusFilter) &&
      (!filterId || item.providerId === filterId),
  );
  const columns = buildColumns(scope, providers, items).filter(
    (column) => !filterId || column.id === filterId,
  );
  const showProvider =
    scope.mode === "patient" ||
    new Set(visibleItems.map((item) => item.providerId)).size > 1;

  const clinic = settings ? clinicWindow(settings) : null;
  const nowMinutes = now === null ? null : minutesOfDay(now);
  const todayOffset =
    clinic &&
    nowMinutes !== null &&
    nowMinutes >= clinic.opening &&
    nowMinutes < clinic.closing
      ? nowMinutes - clinic.opening
      : null;
  const dayOffset = selectedDate === todayKey ? todayOffset : null;

  const actions = useAppointmentActions();
  const [pending, setPending] = useState<PendingAction | null>(null);
  function actionsFor(item: AppointmentListItem): AppointmentAction[] {
    return appointmentActionsFor(item, user);
  }
  function onAct(item: AppointmentListItem, action: AppointmentAction): void {
    setPending({ item, action });
  }
  const showAllergy = !isPatient;
  const common = {
    scope,
    now,
    actionsFor,
    onAct,
    onEdit: canWrite ? schedule.form.openEdit : undefined,
    showAllergy,
  };

  const [pickerOpen, setPickerOpen] = useState(false);
  const [bookingDate, setBookingDate] = useState<string | null>(null);
  function openBooking(dateKey: string | null): void {
    setBookingDate(dateKey);
    setPickerOpen(true);
  }
  function pickDoctor(doctor: DoctorProfile): void {
    setPickerOpen(false);
    gate.requestBooking(doctor, BOOK_RETURN);
    if (bookingDate) gate.booking.setDateKey(bookingDate);
  }

  const bookParam = searchParams.get("book") === "1";
  const providerParam = searchParams.get("providerId");
  const patientParam = searchParams.get("patientId");
  const [bookHandled, setBookHandled] = useState(false);
  const [bookRequest, setBookRequest] = useState<BookRequest | null>(null);
  if (!bookHandled && bookParam && !authLoading && user) {
    const request: BookRequest | null = canBook
      ? providerParam
        ? { kind: "doctor", providerId: providerParam }
        : { kind: "picker" }
      : canWrite && patientParam
        ? { kind: "create", patientId: patientParam }
        : null;
    if (request) {
      setBookHandled(true);
      if (request.kind === "picker") setPickerOpen(true);
      else setBookRequest(request);
    }
  }
  const onBookRequest = useEffectEvent(
    (request: BookRequest, isActive: () => boolean): void => {
      if (request.kind === "create") {
        schedule.form.openCreate(request.patientId);
      } else if (request.kind === "doctor") {
        void findBookableDoctor(request.providerId).then((doctor) => {
          if (!isActive()) return;
          if (doctor) gate.requestBooking(doctor, BOOK_RETURN);
          else setPickerOpen(true);
        });
      }
    },
  );
  useEffect(() => {
    if (bookRequest === null) return;
    let active = true;
    onBookRequest(bookRequest, () => active);
    return (): void => {
      active = false;
    };
  }, [bookRequest]);

  const loaded =
    range !== null &&
    clinic !== null &&
    schedule.items !== undefined &&
    (scope.mode !== "all" || schedule.providers !== undefined);

  const navMode = rangeMode;
  const navLabel =
    selectedDate === null
      ? ""
      : navMode === "month"
        ? monthLabel(selectedDate)
        : navMode === "week"
          ? weekLabel(selectedDate)
          : dayLabel(selectedDate);

  function selectDay(dateKey: string): void {
    updateParams({ date: dateKey });
  }
  const emptyText = "No appointments in this period.";

  let body: ReactNode;
  if (scope.mode === "none")
    body = (
      <Surface>
        <p
          className="m-0 py-6 text-center text-sm"
          style={{ color: "var(--mp-muted)" }}
        >
          No appointments are linked to your account.
        </p>
      </Surface>
    );
  else if (!loaded || !clinic || !range || !selectedDate)
    body = schedule.error ? (
      <ErrorCallout message={schedule.error} onRetry={schedule.retry} />
    ) : (
      <Flex justify="center" py="9">
        <Spinner size="3" />
      </Flex>
    );
  else if (view === "month") {
    const selectedItems = visibleItems;
    const dayEmpty = !selectedItems.some(
      (item) => dateKeyOf(item.appointmentDateTime) === selectedDate,
    );
    const bookable =
      canBook && dayEmpty && todayKey !== null && selectedDate >= todayKey;
    body = (
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <MonthCalendar
          {...common}
          days={monthGridDays(selectedDate)}
          monthDate={selectedDate}
          todayKey={todayKey}
          selectedKey={selectedDate}
          items={visibleItems}
          compact={narrow}
          canBook={canBook}
          duration={duration}
          onSelectDay={selectDay}
          onBookDay={openBooking}
        />
        <Surface
          padding="md"
          aria-label={`Visits on ${dayHeading(selectedDate)}`}
        >
          <Flex align="center" justify="between" mb="3" gap="2" wrap="wrap">
            <h2
              className="m-0 text-base font-semibold"
              style={{ color: "var(--mp-ink)" }}
            >
              {dayHeading(selectedDate)}
            </h2>
            {bookable && (
              <Button
                size="1"
                color="teal"
                onClick={(): void => openBooking(selectedDate)}
              >
                Book on this day
              </Button>
            )}
          </Flex>
          <DayAgenda
            {...common}
            items={selectedItems}
            days={[selectedDate]}
            todayKey={todayKey}
            duration={duration}
            showProvider={showProvider}
            providerOrder={toneOrder}
            emptyText="No visits on this day."
          />
        </Surface>
      </div>
    );
  } else if (view === "week")
    body = (
      <WeekCalendar
        {...common}
        days={weekDays(selectedDate)}
        todayKey={todayKey}
        items={visibleItems}
        clinic={clinic}
        nowOffset={todayOffset}
        onPickDay={(dateKey): void =>
          updateParams({ date: dateKey, view: "day" })
        }
      />
    );
  else if (view === "day")
    body = (
      <DayCalendar
        {...common}
        columns={columns}
        items={visibleItems}
        clinic={clinic}
        nowOffset={dayOffset}
        toneOrder={toneOrder}
      />
    );
  else
    body = (
      <DayAgenda
        {...common}
        items={visibleItems}
        days={range.days}
        todayKey={todayKey}
        duration={duration}
        showProvider={showProvider}
        providerOrder={toneOrder}
        emptyText={emptyText}
      />
    );

  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle={
          isPatient
            ? "Your visits. Book a new one with a doctor."
            : "Scheduled visits between patients and doctors."
        }
      />

      {isDoctor && (
        <div className="mb-4">
          <PendingRequestsInbox
            items={inbox.items}
            more={inbox.more}
            loading={inbox.loading}
            error={inbox.error}
            onRetry={inbox.reload}
            scope={scope}
            actionsFor={actionsFor}
            onAct={onAct}
            duration={duration}
          />
        </div>
      )}

      <AppointmentToolbar
        ready={selectedDate !== null}
        navLabel={navLabel}
        onToday={(): void => updateParams({ date: null })}
        onPrevious={(): void => {
          if (selectedDate)
            updateParams({ date: shiftDate(navMode, selectedDate, -1) });
        }}
        onNext={(): void => {
          if (selectedDate)
            updateParams({ date: shiftDate(navMode, selectedDate, 1) });
        }}
        view={view}
        options={narrow ? [] : options}
        onViewChange={(next): void => updateParams({ view: next })}
        status={statusFilter}
        onStatusChange={(next): void =>
          updateParams({ status: next === ALL_STATUSES ? null : next })
        }
        provider={
          scope.mode === "all"
            ? {
                value: providerFilter,
                options: providers.map((provider) => ({
                  id: provider.id,
                  name: fullName(provider),
                })),
                onChange: setProviderFilter,
              }
            : undefined
        }
        clinic={
          manyClinics
            ? {
                value: scope.mode === "clinic" ? scope.clinicId : "",
                options: (clinics.data ?? [])
                  .filter(
                    (c) =>
                      baseScope.mode === "clinic" &&
                      baseScope.clinicIds.includes(c.id),
                  )
                  .map((c) => ({ id: c.id, name: c.name })),
                onChange: setClinicChoice,
              }
            : undefined
        }
        canWrite={canWrite}
        onCreate={(): void => schedule.form.openCreate()}
        canBook={canBook}
        onBook={(): void => openBooking(null)}
      />

      {narrow && !isPatient && selectedDate && (
        <div className="mt-3">
          <WeekStrip
            days={weekDays(selectedDate)}
            todayKey={todayKey}
            selectedKey={selectedDate}
            onSelect={selectDay}
          />
        </div>
      )}

      {scope.mode !== "none" && loaded && schedule.error && (
        <div className="mt-4">
          <ErrorCallout message={schedule.error} onRetry={schedule.retry} />
        </div>
      )}

      <div className="mt-4">{body}</div>

      {canWrite && (
        <>
          <AppointmentFormDialog
            open={schedule.form.open}
            onOpenChange={schedule.form.onOpenChange}
            appointment={schedule.form.editing}
            onSave={schedule.save}
            defaultDateTime={
              selectedDate && clinic
                ? `${selectedDate}T${clock24(clinic.opening)}`
                : undefined
            }
            defaultPatientId={schedule.form.patientId}
            onDelete={(appointment): void => {
              schedule.form.onOpenChange(false);
              schedule.setDeleting(appointment);
            }}
          />
          <ConfirmDeleteDialog
            open={schedule.deleting !== null}
            onOpenChange={(open): void => {
              if (!open) schedule.setDeleting(null);
            }}
            title="Delete appointment?"
            description={
              schedule.deleting
                ? `The appointment for ${schedule.deleting.patientName} on ${formatDateTime(schedule.deleting.appointmentDateTime)} will be permanently removed. This cannot be undone.`
                : ""
            }
            onConfirm={(): void => {
              if (schedule.deleting) schedule.remove(schedule.deleting);
            }}
          />
        </>
      )}

      {canBook && (
        <>
          <DoctorPickerDialog
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            onPick={pickDoctor}
          />
          <DoctorBookingDialogs gate={gate} returnTo={BOOK_RETURN} />
        </>
      )}

      <ConfirmActionDialog
        open={pending !== null}
        onOpenChange={(open): void => {
          if (!open) setPending(null);
        }}
        title={pending ? ACTION_QUESTION[pending.action] : ""}
        description={
          pending ? (
            <>
              <Text as="p" size="2" mb="2">
                {pending.item.patientName} ·{" "}
                {timeSpan(pending.item.appointmentDateTime, duration)}
              </Text>
              {showAllergy &&
                severityLevel(pending.item.patientHighestAllergySeverity) ===
                  "SEVERE" && (
                  <Text
                    as="p"
                    size="2"
                    weight="bold"
                    style={{ color: "var(--mp-danger)" }}
                  >
                    {pending.item.patientName} has a SEVERE allergy on record.
                    Check before the visit.
                  </Text>
                )}
            </>
          ) : (
            ""
          )
        }
        confirmLabel={pending ? ACTION_LABEL[pending.action] : "Confirm"}
        confirmColor={
          pending?.action === "decline" || pending?.action === "cancel"
            ? "red"
            : "teal"
        }
        onConfirm={(): void => {
          if (pending) actions.run(pending.item, pending.action);
          setPending(null);
        }}
      />
    </>
  );
}
