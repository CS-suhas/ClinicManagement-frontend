import type { JSX } from "react";

("use client");

import { DoctorDirectoryPage } from "@/features/doctors/components/doctor-directory";

export default function DoctorsPage(): JSX.Element {
  return <DoctorDirectoryPage />;
}
