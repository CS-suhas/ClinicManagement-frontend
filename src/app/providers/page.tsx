import type { JSX } from "react";

("use client");

import { ProviderList } from "@/features/providers/components/provider-list";

export default function Page(): JSX.Element {
  return <ProviderList />;
}
