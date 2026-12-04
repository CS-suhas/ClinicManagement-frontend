import type { Locator, Page, Request } from "@playwright/test";
import type {
  ClinicResponse,
  ClinicSummaryResponse,
  HttpValidationProblemDetails,
  MeResponse,
  ProviderResponse,
  ProviderVerificationStatus,
} from "@/lib/api";
import { buildMe } from "../fixtures";
import type { Reply } from "../mock-api";

export type Paged<T> = {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export function pageOf<T>(items: T[], pageSize = 20): Paged<T> {
  return { items, totalCount: items.length, page: 1, pageSize };
}

export function adminMe(): MeResponse {
  return buildMe({
    subject: "admin-1",
    roles: ["admin"],
    displayName: "Ana Admin",
  });
}

export function clinicAdminMe(clinicIds: string[]): MeResponse {
  return buildMe({
    subject: "clinic-admin-1",
    roles: ["clinicadmin"],
    displayName: "Cara Clinic",
    clinicAdminOf: clinicIds,
  });
}

export function buildClinicResponse(
  overrides: Partial<ClinicResponse> = {},
): ClinicResponse {
  return {
    id: "clinic-1",
    name: "Central Clinic",
    address: "12 Main Street, Colombo",
    phoneNumber: "+94 11 234 5678",
    ...overrides,
  };
}

export function buildClinicSummary(
  clinic: ClinicResponse,
  providers: ProviderResponse[],
): ClinicSummaryResponse {
  return {
    clinic,
    providerCount: providers.length,
    todayAppointmentCount: 0,
    topSpecialties: [...new Set(providers.map((p) => p.specialty))],
    providers,
  };
}

export function validationProblem(
  errors: Record<string, string[]>,
): HttpValidationProblemDetails {
  return {
    title: "One or more validation errors occurred.",
    status: 400,
    errors,
  };
}

export type ProviderStore = {
  search: Responder;
  ofClinic: Responder;
  decide: (status: ProviderVerificationStatus) => Responder;
};

type Responder = (request: Request, url: URL) => Reply;

export function providerStore(initial: ProviderResponse[]): ProviderStore {
  let rows = [...initial];
  function setStatus(id: string, status: ProviderVerificationStatus): void {
    rows = rows.map((p) =>
      p.id === id ? { ...p, verificationStatus: status } : p,
    );
  }
  return {
    search: (_request, url): Reply => {
      const status = url.searchParams.get("verificationStatus");
      const needle = (url.searchParams.get("Search") ?? "").toLowerCase();
      const items = rows.filter(
        (p) =>
          (!status || p.verificationStatus === status) &&
          `${p.firstName} ${p.lastName}`.toLowerCase().includes(needle),
      );
      return { body: pageOf(items, 100) };
    },
    ofClinic: (_request, url): Reply => {
      const clinicId = url.pathname.split("/").at(-2);
      return { body: rows.filter((p) => p.clinicId === clinicId) };
    },
    decide:
      (status): Responder =>
      (_request, url): Reply => {
        const id = url.pathname.split("/").at(-2) ?? "";
        setStatus(id, status);
        return { status: 204 };
      },
  };
}

export function doctorRow(scope: Page | Locator, name: string): Locator {
  const page = "goto" in scope ? scope : scope.page();
  return scope.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: `${name}, show details` }),
  });
}

export function toasts(page: Page): Locator {
  return page.getByRole("region", { name: "Notifications" });
}
