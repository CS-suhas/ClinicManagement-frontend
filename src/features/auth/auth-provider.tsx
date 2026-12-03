"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useMemo } from "react";
import { session } from "@/lib/auth/session";
import { getCurrentUser, ME_KEY } from "./api";
import type { CurrentUser, SignInOptions } from "./schemas";
import type { AuthState } from "./types";

export function AuthProvider({ children }: { children: ReactNode }): ReactNode {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      session.onSessionExpired(() => queryClient.setQueryData(ME_KEY, null)),
    [queryClient],
  );
  return children;
}

export function useAuth(): AuthState {
  const queryClient = useQueryClient();
  const { data, isPending, refetch } = useQuery({
    queryKey: ME_KEY,
    queryFn: () => getCurrentUser().catch(() => null),
    staleTime: Number.POSITIVE_INFINITY,
  });

  const signIn = useCallback(
    async (options?: SignInOptions): Promise<never> => {
      await session.signIn(options);
      return new Promise<never>(() => {});
    },
    [],
  );

  const completeSignIn = useCallback(async (): Promise<{
    user: CurrentUser | null;
    returnTo: string | null;
  }> => {
    const { returnTo } = await session.completeSignIn();
    const user = await queryClient.fetchQuery({
      queryKey: ME_KEY,
      queryFn: getCurrentUser,
    });
    return { user, returnTo };
  }, [queryClient]);

  const signOut = useCallback(async (): Promise<void> => {
    await session.signOut();
    queryClient.setQueryData(ME_KEY, null);
  }, [queryClient]);

  const refresh = useCallback(async (): Promise<void> => {
    await refetch();
  }, [refetch]);

  const user = data ?? null;

  return useMemo(
    (): AuthState => ({
      user,
      loading: isPending,
      signIn,
      completeSignIn,
      signOut,
      refresh,
    }),
    [user, isPending, signIn, completeSignIn, signOut, refresh],
  );
}
