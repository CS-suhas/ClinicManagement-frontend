"use client";

import { type JSX, use } from "react";
import { PatientDetailPage } from "@/features/patient-detail/components/patient-detail-page";

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}): JSX.Element {
  const { id } = use(params);
  const { tab } = use(searchParams);
  return <PatientDetailPage patientId={id} tab={tab} />;
}
