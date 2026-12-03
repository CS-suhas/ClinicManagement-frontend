"use client";

import { useMutation } from "@tanstack/react-query";
import { notify } from "@/components/notifications";
import { PROVIDER_CHANGES } from "@/lib/query-client";
import { getErrorMessage } from "@/lib/utils";
import { decideProvider } from "../api";
import type { Provider } from "../schemas";
import type { Decision, DecisionTarget, ProviderDecisions } from "../types";
import { providerFullName } from "../utils";

const DECISION_VERB: Record<Decision, string> = {
  verify: "verified",
  reject: "rejected",
};

export function useProviderDecisions(): ProviderDecisions {
  const single = useMutation({
    meta: { invalidates: PROVIDER_CHANGES },
    mutationFn: ({
      provider,
      decision,
    }: {
      provider: DecisionTarget;
      decision: Decision;
    }) => decideProvider(provider.id, decision),
    onSuccess: (_, { provider, decision }) =>
      notify.success(
        `${providerFullName(provider)} ${DECISION_VERB[decision]}`,
      ),
    onError: (e, { provider, decision }) =>
      notify.error(
        `Could not ${decision} ${providerFullName(provider)}: ${getErrorMessage(e)}`,
      ),
  });

  const bulk = useMutation({
    meta: { invalidates: PROVIDER_CHANGES },
    mutationFn: async ({
      decision,
      targets,
    }: {
      decision: Decision;
      targets: Provider[];
    }): Promise<{ decision: Decision; done: number; failed: number }> => {
      let failed = 0;
      for (const provider of targets) {
        try {
          await decideProvider(provider.id, decision);
        } catch {
          failed++;
        }
      }
      return { decision, done: targets.length - failed, failed };
    },
    onSuccess: ({ decision, done, failed }) => {
      const summary = `${done} ${DECISION_VERB[decision]}${failed ? `, ${failed} failed` : ""}`;
      if (failed > 0) notify.error(summary);
      else notify.success(summary);
    },
  });

  function decide(provider: DecisionTarget, decision: Decision): void {
    single.mutate({ provider, decision });
  }

  return {
    decide,
    deciding: single.isPending,
    decidingId: single.isPending
      ? (single.variables?.provider.id ?? null)
      : null,
    bulk,
  };
}
