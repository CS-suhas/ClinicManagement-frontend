import { type JSX, Suspense } from "react";
import { AppointmentsView } from "@/features/appointments/components/appointments-view";

export default function Page(): JSX.Element {
  return (
    <Suspense fallback={null}>
      <AppointmentsView />
    </Suspense>
  );
}
