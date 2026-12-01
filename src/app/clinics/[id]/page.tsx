import type { JSX } from "react";
import { ClinicDetailView } from "@/features/clinic-detail/components/clinic-detail-view";

export default async function ClinicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
  const { id } = await params;
  return <ClinicDetailView clinicId={id} />;
}
