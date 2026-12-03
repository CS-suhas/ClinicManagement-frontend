import type { CurrentUser } from "@/features/auth/schemas";
import type { MeDashboard } from "@/features/dashboard/schemas";
import type { NotificationItem } from "../types";

export function notificationItems(
  mine: MeDashboard | null,
  user: Pick<CurrentUser, "roles"> | null,
): NotificationItem[] {
  if (!mine || !user) return [];
  const items: NotificationItem[] = [];

  if (mine.admin) {
    const approvals = mine.admin.pendingProviderVerificationCount;
    if (approvals > 0)
      items.push({
        id: `approvals:${approvals}`,
        text: plural(approvals, "doctor application", "waiting for approval"),
        href: "/approvals",
      });
  }

  const joinRequests = mine.clinicAdmin?.pendingProviderVerificationCount ?? 0;
  if (joinRequests > 0)
    items.push({
      id: `join-requests:${joinRequests}`,
      text: plural(joinRequests, "doctor join request", "to review"),
      href: "/clinic-doctors",
    });

  const requests = mine.doctor?.pendingRequestCount ?? 0;
  if (requests > 0)
    items.push({
      id: `requests:${requests}`,
      text: plural(requests, "appointment request", "to answer"),
      href: "/appointments?status=REQUESTED",
    });

  for (const decision of mine.patient?.recentDecisions ?? []) {
    const accepted = decision.status === "CONFIRMED";
    items.push({
      id: `decision:${decision.appointmentId}:${decision.status}`,
      text: `${decision.providerName} ${accepted ? "accepted" : "rejected"} your appointment request`,
      href: "/appointments",
      at: decision.decidedAtUtc,
    });
  }

  return items;
}

function plural(count: number, noun: string, tail: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"} ${count === 1 ? "is" : "are"} ${tail}`;
}

export const NOTIFICATION_SEEN_KEY = "medipulse:notifications-seen";
const MAX_REMEMBERED = 200;

const seenListeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedIds: string[] = [];

function parseSeenIds(raw: string | null): string[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(NOTIFICATION_SEEN_KEY);
  } catch {
    return null;
  }
}

function notifySeenListeners(): void {
  for (const listener of seenListeners) listener();
}

function onStorage(event: StorageEvent): void {
  if (event.key === NOTIFICATION_SEEN_KEY || event.key === null)
    notifySeenListeners();
}

export function readSeenIds(): string[] {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedIds = parseSeenIds(raw);
  }
  return cachedIds;
}

export function subscribeSeenIds(listener: () => void): () => void {
  if (seenListeners.size === 0) window.addEventListener("storage", onStorage);
  seenListeners.add(listener);
  return (): void => {
    seenListeners.delete(listener);
    if (seenListeners.size === 0)
      window.removeEventListener("storage", onStorage);
  };
}

export function writeSeenIds(ids: string[]): void {
  try {
    window.localStorage.setItem(
      NOTIFICATION_SEEN_KEY,
      JSON.stringify(ids.slice(-MAX_REMEMBERED)),
    );
  } catch {}
  notifySeenListeners();
}
