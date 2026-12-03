"use client";

import { Button, Flex, Heading, Text } from "@radix-ui/themes";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  type JSX,
  Suspense,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
} from "react";
import { AsyncContent } from "@/components/async-content";
import { ClinicChip } from "@/components/glance";
import { PublicNavbar } from "@/components/public-navbar";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { RelativeTime } from "@/components/ui/relative-time";
import { Surface } from "@/components/ui/surface";
import { useAuth } from "@/features/auth/auth-provider";
import { formatFee } from "@/lib/money";
import { useNextFreeSlot } from "../api";
import type { DoctorProfile } from "../types";
import { DoctorBookingDialogs } from "./doctor-booking-dialogs";
import { useBookableDoctor } from "./use-bookable-doctor";
import { useBookingGate } from "./use-booking-gate";

export function DoctorDetailView({
  providerId,
}: {
  providerId: string;
}): JSX.Element {
  return (
    <Suspense fallback={null}>
      <DoctorDetail providerId={providerId} />
    </Suspense>
  );
}

function DoctorDetail({ providerId }: { providerId: string }): JSX.Element {
  const searchParams = useSearchParams();
  const nameId = useId();
  const wantsBooking = searchParams.get("book") === "1";
  const { loading: authLoading } = useAuth();
  const gate = useBookingGate();
  const doctor = useBookableDoctor(providerId);
  const nextFree = useNextFreeSlot(providerId);

  const returnTo = `/doctors/${providerId}`;
  const bookReturnTo = `/doctors/${providerId}?book=1`;

  const autoOpened = useRef(false);
  const openBooking = useEffectEvent((profile: DoctorProfile): void => {
    gate.requestBooking(profile, bookReturnTo);
  });
  useEffect(() => {
    if (!wantsBooking || autoOpened.current || authLoading || !doctor.data)
      return;
    autoOpened.current = true;
    openBooking(doctor.data);
  }, [wantsBooking, authLoading, doctor.data]);

  const name = doctor.data?.name ?? "Doctor";

  return (
    <div className="min-h-screen" style={{ background: "var(--mp-bg)" }}>
      <PublicNavbar
        crumbs={[
          { label: "Home", href: "/" },
          { label: "Find doctors", href: "/doctors" },
          { label: name },
        ]}
      />

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-8 md:px-12">
        <AsyncContent
          loading={doctor.loading}
          error={doctor.error}
          isEmpty={doctor.data === undefined}
          onRetry={doctor.reload}
        >
          {doctor.data === null ? (
            <Surface padding="lg">
              <Text as="p" size="3" weight="medium">
                This doctor is not available to book.
              </Text>
              <Text as="p" size="2" mt="2" style={{ color: "var(--mp-muted)" }}>
                <Link href="/doctors" style={{ color: "var(--mp-primary)" }}>
                  Browse all doctors
                </Link>
              </Text>
            </Surface>
          ) : (
            doctor.data && (
              <Surface padding="lg" as="section" aria-labelledby={nameId}>
                <Flex align="center" gap="4" wrap="wrap">
                  <PersonAvatar name={doctor.data.name} size={72} />
                  <div className="min-w-0 flex-1">
                    <Heading
                      id={nameId}
                      as="h1"
                      size="6"
                      style={{ color: "var(--mp-ink)" }}
                    >
                      {doctor.data.name}
                    </Heading>
                    <Text as="p" size="3" style={{ color: "var(--mp-muted)" }}>
                      {doctor.data.specialties.join(", ")}
                    </Text>
                  </div>
                </Flex>

                <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt
                      className="text-xs font-semibold uppercase tracking-wide"
                      style={{ color: "var(--mp-muted)" }}
                    >
                      Consultation fee
                    </dt>
                    <dd
                      className="m-0 mt-1 text-base font-semibold tabular-nums"
                      style={{ color: "var(--mp-ink)" }}
                    >
                      {formatFee(doctor.data.consultationFee ?? null)}
                    </dd>
                  </div>
                  <div>
                    <dt
                      className="text-xs font-semibold uppercase tracking-wide"
                      style={{ color: "var(--mp-muted)" }}
                    >
                      Clinic
                    </dt>
                    <dd className="m-0 mt-1 flex flex-wrap items-center gap-2">
                      {doctor.data.clinicId ? (
                        <>
                          <ClinicChip
                            clinic={{
                              id: doctor.data.clinicId,
                              name: doctor.data.clinicName,
                            }}
                          />
                          <Link
                            href={`/doctors?clinicId=${encodeURIComponent(doctor.data.clinicId)}`}
                            className="text-sm font-semibold"
                            style={{ color: "var(--mp-primary)" }}
                          >
                            Find a doctor here
                          </Link>
                        </>
                      ) : (
                        <Text size="2" style={{ color: "var(--mp-muted)" }}>
                          No clinic listed
                        </Text>
                      )}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt
                      className="text-xs font-semibold uppercase tracking-wide"
                      style={{ color: "var(--mp-muted)" }}
                    >
                      Next free slot
                    </dt>
                    <dd
                      className="m-0 mt-1 text-base"
                      style={{ color: "var(--mp-ink)" }}
                    >
                      {nextFree.isPending && nextFree.data === undefined ? (
                        "Checking availability…"
                      ) : nextFree.data ? (
                        <RelativeTime iso={nextFree.data} />
                      ) : (
                        "No free slot in the next week"
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="sticky bottom-4 mt-6 flex justify-end">
                  <Button
                    size="3"
                    color="teal"
                    disabled={authLoading}
                    onClick={(): void =>
                      gate.requestBooking(
                        doctor.data as NonNullable<typeof doctor.data>,
                        bookReturnTo,
                      )
                    }
                  >
                    Book appointment
                  </Button>
                </div>
              </Surface>
            )
          )}
        </AsyncContent>
      </main>

      <DoctorBookingDialogs gate={gate} returnTo={returnTo} />
    </div>
  );
}
