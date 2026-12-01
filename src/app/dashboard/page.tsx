import type { JSX } from "react";

("use client");

import { DashboardView } from "@/features/dashboard/components/dashboard-view";

export default function Page(): JSX.Element {
  return <DashboardView />;
}
