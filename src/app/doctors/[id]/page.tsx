"use client";

import { type JSX, use } from "react";
import { DoctorDetailView } from "@/features/doctors/components/doctor-detail-view";

export default function DoctorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): JSX.Element {
  const { id } = use(params);
  return <DoctorDetailView providerId={id} />;
}
