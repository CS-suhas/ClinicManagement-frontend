import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Create patient profile · MediPulse Life",
};

export default function PatientOnboardingLayout({
  children,
}: {
  children: ReactNode;
}): ReactNode {
  return children;
}
