import type { Dispatch, SetStateAction } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { CurrentUser } from "@/features/auth/schemas";
import type { ALL_STATUSES } from "./components/appointment-toolbar";
import type {
  AppointmentAction,
  AppointmentFormValues,
  AppointmentInput,
  AppointmentListItem,
  AppointmentSettings,
  AppointmentStatus,
  Provider,
} from "./schemas";

export type DateWindow = { from: string; to: string };

export type Lookups = {
  patients: { id: string; firstName: string; lastName: string }[];
  clinics: { id: string; name: string }[];
  providers: Provider[];
};

export type FormApi = UseFormReturn<
  AppointmentFormValues,
  unknown,
  AppointmentFormValues
>;

export type RangeMode = "day" | "week" | "month";

export type DateRange = {
  from: string;
  to: string;
  days: string[];
};

export type StatusFilter = typeof ALL_STATUSES | AppointmentStatus;

export type GridCommon = {
  scope: AppointmentScope;
  now: number | null;
  actionsFor: (item: AppointmentListItem) => AppointmentAction[];
  onAct: (item: AppointmentListItem, action: AppointmentAction) => void;
  onEdit?: (item: AppointmentListItem) => void;
  showAllergy: boolean;
};

export type ScheduleColumn = {
  id: string;
  name: string;
  specialty: string;
  isYou: boolean;
};

export type AppointmentView = "month" | "day" | "week" | "list";

export type ClinicWindow = {
  opening: number;
  closing: number;
  duration: number;
};

export type PendingAction = {
  item: AppointmentListItem;
  action: AppointmentAction;
};

export type AppointmentSchedule = {
  settings: AppointmentSettings | undefined;
  providers: Provider[] | undefined;
  items: AppointmentListItem[] | undefined;
  error: string | null;
  retry: () => void;
  save: (
    input: AppointmentInput,
    editing: AppointmentListItem | null,
  ) => Promise<void>;
  remove: (item: AppointmentListItem) => void;
  form: {
    open: boolean;
    editing: AppointmentListItem | null;
    patientId: string | undefined;
    openCreate: (patientId?: string) => void;
    openEdit: (item: AppointmentListItem) => void;
    onOpenChange: (open: boolean) => void;
  };
  deleting: AppointmentListItem | null;
  setDeleting: Dispatch<SetStateAction<AppointmentListItem | null>>;
};

export type PendingRequestsResult = {
  items: AppointmentListItem[];
  more: boolean;
  error: string | null;
  loading: boolean;
  reload: () => void;
};

export type ActingUser = Pick<CurrentUser, "roles" | "patient" | "provider">;

export type ActionTarget = Pick<
  AppointmentListItem,
  "patientId" | "providerId"
>;

export type AppointmentScope =
  | { mode: "all"; canWrite: boolean }
  | { mode: "clinic"; clinicId: string; clinicIds: string[] }
  | { mode: "provider"; providerId: string }
  | { mode: "patient"; patientId: string }
  | { mode: "none" };
