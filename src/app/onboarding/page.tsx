"use client";

import { Flex, Spinner } from "@radix-ui/themes";
import { type JSX, Suspense } from "react";
import { OnboardingFlow } from "@/features/onboarding/components/onboarding-flow";

export default function OnboardingPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <Flex justify="center" py="9">
          <Spinner size="3" />
        </Flex>
      }
    >
      <OnboardingFlow />
    </Suspense>
  );
}
