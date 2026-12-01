import type { CurrentUser, Role, SignInOptions } from "./schemas";

export type AuthState = {
  user: CurrentUser | null;
  loading: boolean;
  signIn: (options?: SignInOptions) => Promise<never>;
  completeSignIn: () => Promise<{
    user: CurrentUser | null;
    returnTo: string | null;
  }>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

export type NavBadge = "approvals" | "clinicApprovals";

export type NavItem = {
  href: string;
  label: string;
  roles: readonly Role[] | null;
  badge?: NavBadge;
};
