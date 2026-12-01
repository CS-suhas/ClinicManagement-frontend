import { Badge } from "@radix-ui/themes";
import type { JSX } from "react";

export function severityLabel(severity: string): string {
  return severity
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function SeverityBadge({ severity }: { severity: string }): JSX.Element {
  return <Badge variant="soft">{severityLabel(severity)}</Badge>;
}
