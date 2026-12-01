import type { MeDashboardResponse } from "@/lib/api";

export type NotificationItem = {
  id: string;
  text: string;
  href: string;
  at?: string | null;
};

export type MyDashboardResult = {
  data: MeDashboardResponse | null;
  reload: () => void;
};
