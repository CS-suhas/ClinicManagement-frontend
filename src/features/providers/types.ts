import type { Mutation, ProviderSummaryResponse } from "@/lib/api";
import type { Provider } from "./schemas";

export type Decision = "verify" | "reject";

export type ProviderPanel = {
  clinic: NonNullable<ProviderSummaryResponse["clinic"]> | null;
  nextAvailableStart: string | null;
  todaySlots: { busy: number; total: number } | null;
};

export type DecisionTarget = Pick<Provider, "id" | "firstName" | "lastName">;

export type ProviderDecisions = {
  decide: (provider: DecisionTarget, decision: Decision) => void;
  deciding: boolean;
  decidingId: string | null;
  bulk: Mutation<
    { decision: Decision; done: number; failed: number },
    { decision: Decision; targets: Provider[] },
    Error
  >;
};
