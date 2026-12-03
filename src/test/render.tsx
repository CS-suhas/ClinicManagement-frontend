import { Theme } from "@radix-ui/themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  type RenderHookResult,
  type RenderResult,
  render,
  renderHook,
} from "@testing-library/react";
import type { JSX, ReactElement, ReactNode } from "react";
import { ME_KEY } from "@/features/auth/api";
import type { CurrentUser } from "@/features/auth/schemas";

export type ProviderOptions = {
  user?: CurrentUser | null;
  queryClient?: QueryClient;
};

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
      mutations: { retry: false },
    },
  });
}

export function buildUser(overrides: Partial<CurrentUser> = {}): CurrentUser {
  return {
    subject: "user-1",
    roles: [],
    displayName: "Test User",
    patient: null,
    provider: null,
    clinicAdminOf: [],
    ...overrides,
  };
}

function TestProviders({
  queryClient,
  children,
}: {
  queryClient: QueryClient;
  children: ReactNode;
}): JSX.Element {
  return (
    <QueryClientProvider client={queryClient}>
      <Theme>{children}</Theme>
    </QueryClientProvider>
  );
}

function prepareClient({
  user = null,
  queryClient = createTestQueryClient(),
}: ProviderOptions): QueryClient {
  queryClient.setQueryData(ME_KEY, user);
  return queryClient;
}

export function renderWithProviders(
  ui: ReactElement,
  options: ProviderOptions = {},
): RenderResult {
  const queryClient = prepareClient(options);
  return render(ui, {
    wrapper: ({ children }) => (
      <TestProviders queryClient={queryClient}>{children}</TestProviders>
    ),
  });
}

export function renderHookWithProviders<T>(
  hook: () => T,
  options: ProviderOptions = {},
): RenderHookResult<T, unknown> {
  const queryClient = prepareClient(options);
  return renderHook(hook, {
    wrapper: ({ children }) => (
      <TestProviders queryClient={queryClient}>{children}</TestProviders>
    ),
  });
}
