import type { ReactNode } from "react";

export type LinkTone = "default" | "attention" | "alert";

export type LinkCard = {
  href: string;
  title: string;
  hint: string;
  icon: ReactNode;
  count?: number | null;
  tone: LinkTone;
  rank: number;
};
