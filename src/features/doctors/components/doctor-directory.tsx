"use client";

import { Heading, Text } from "@radix-ui/themes";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type JSX,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AsyncContent } from "@/components/async-content";
import { PublicNavbar } from "@/components/public-navbar";
import { SearchField } from "@/components/search-field";
import { useAllClinics } from "@/features/clinics/api";
import { getErrorMessage } from "@/lib/utils";
import { useDirectory } from "../api";
import type { DoctorFilterValues, DoctorProfile } from "../types";
import { DoctorBookingDialogs } from "./doctor-booking-dialogs";
import { DEFAULT_FILTERS, DoctorFilters } from "./doctor-filters";
import { DoctorList } from "./doctor-list";
import { toDoctorProfile } from "./doctor-profile";
import { filterDoctors, specialtyOptions } from "./filter-doctors";
import { useBookingGate } from "./use-booking-gate";

function directoryHref(
  clinicId: string,
  query: string,
  specialty: string,
): string {
  const params = new URLSearchParams();
  if (clinicId) params.set("clinicId", clinicId);
  if (query.trim()) params.set("q", query.trim());
  if (specialty) params.set("specialty", specialty);
  const search = params.toString();
  return search ? `/doctors?${search}` : "/doctors";
}

const QUERY_WRITE_DELAY_MS = 300;

function replaceSearchParam(name: string, value: string): void {
  const params = new URLSearchParams(window.location.search);
  if (value) params.set(name, value);
  else params.delete(name);
  const search = params.toString();
  const { pathname } = window.location;
  window.history.replaceState(
    null,
    "",
    search ? `${pathname}?${search}` : pathname,
  );
}

export function DoctorDirectoryPage(): JSX.Element {
  return (
    <Suspense fallback={null}>
      <DoctorDirectory />
    </Suspense>
  );
}

function DoctorDirectory(): JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const clinicId = searchParams.get("clinicId") ?? "";
  const gate = useBookingGate();

  const specialty = searchParams.get("specialty") ?? "";
  const urlQuery = searchParams.get("q") ?? "";

  const [otherFilters, setOtherFilters] = useState<
    Omit<DoctorFilterValues, "specialty">
  >({ gender: DEFAULT_FILTERS.gender, fee: DEFAULT_FILTERS.fee });
  const filters: DoctorFilterValues = { ...otherFilters, specialty };

  const [query, setQuery] = useState(urlQuery);
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery);
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery);
    if (urlQuery !== query.trim()) setQuery(urlQuery);
  }

  const queryTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    return (): void => window.clearTimeout(queryTimer.current);
  }, []);

  function cancelQueryWrite(): void {
    window.clearTimeout(queryTimer.current);
  }

  function changeQuery(value: string): void {
    setQuery(value);
    cancelQueryWrite();
    queryTimer.current = window.setTimeout((): void => {
      replaceSearchParam("q", value.trim());
    }, QUERY_WRITE_DELAY_MS);
  }

  function showAllDoctors(): void {
    cancelQueryWrite();
    setQuery("");
  }

  function changeFilters(next: DoctorFilterValues): void {
    setOtherFilters({ gender: next.gender, fee: next.fee });
    if (next.specialty !== specialty)
      replaceSearchParam("specialty", next.specialty);
  }

  const returnTo = directoryHref(clinicId, query, specialty);

  const clinics = useAllClinics();
  const directory = useDirectory(clinicId);

  const clinicList = clinics.data ?? [];
  const clinicById = new Map(clinicList.map((c) => [c.id, c]));
  const loadError = directory.error ?? clinics.error;
  const data =
    directory.data && clinics.data
      ? {
          clinicName: clinicId
            ? (clinicById.get(clinicId)?.name ?? null)
            : null,
          doctors: directory.data.items.map((p) =>
            toDoctorProfile(p, clinicById.get(p.clinicId)),
          ),
        }
      : undefined;

  function setClinicId(id: string): void {
    cancelQueryWrite();
    router.replace(directoryHref(id, query, specialty), {
      scroll: false,
    });
  }

  const doctors = useMemo(
    () =>
      filterDoctors(data?.doctors ?? [], { ...otherFilters, specialty }, query),
    [data, otherFilters, specialty, query],
  );
  const specialties = useMemo(
    () => specialtyOptions(data?.doctors ?? []),
    [data],
  );

  return (
    <div className="min-h-screen" style={{ background: "var(--mp-bg)" }}>
      <PublicNavbar
        crumbs={[{ label: "Home", href: "/" }, { label: "Find doctors" }]}
      />

      <main className="grid gap-8 px-6 py-8 md:px-12 lg:grid-cols-[260px_1fr]">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <DoctorFilters
            values={filters}
            onChange={changeFilters}
            clinics={clinicList}
            clinicId={clinicId}
            onClinicChange={setClinicId}
            specialties={specialties}
          />
        </div>
        <div className="min-w-0">
          <Heading as="h1" size="6" mb="2" style={{ color: "var(--mp-ink)" }}>
            Find doctors
          </Heading>
          {clinicId && (
            <Text as="p" size="2" mb="4" style={{ color: "var(--mp-muted)" }}>
              Doctors at {data?.clinicName ?? "this clinic"}.{" "}
              <Link
                href="/doctors"
                onClick={showAllDoctors}
                className="font-semibold"
                style={{ color: "var(--mp-primary)" }}
              >
                Show all doctors
              </Link>
            </Text>
          )}
          <div className="mb-6">
            <SearchField
              size="3"
              fullWidth
              value={query}
              onChange={changeQuery}
              placeholder="Search by doctor, specialty or place"
            />
          </div>
          <AsyncContent
            loading={directory.isPending || clinics.isPending}
            error={loadError ? getErrorMessage(loadError) : null}
            isEmpty={!data}
            onRetry={(): void => {
              void directory.refetch();
              void clinics.refetch();
            }}
          >
            <DoctorList
              doctors={doctors}
              onBook={(doctor: DoctorProfile): void =>
                gate.requestBooking(doctor, returnTo)
              }
            />
          </AsyncContent>
        </div>
      </main>

      <DoctorBookingDialogs gate={gate} returnTo={returnTo} />
    </div>
  );
}
