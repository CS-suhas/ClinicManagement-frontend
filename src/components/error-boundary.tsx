"use client";

import { QueryErrorResetBoundary } from "@tanstack/react-query";
import { Component, type JSX, type ReactNode } from "react";
import { getErrorMessage } from "@/lib/utils";
import { ErrorCallout } from "./error-callout";

type BoundaryProps = {
  children: ReactNode;
  onReset: () => void;
};

type BoundaryState = {
  failed: boolean;
  error: unknown;
};

class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false, error: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { failed: true, error };
  }

  retry(): void {
    this.props.onReset();
    this.setState({ failed: false, error: null });
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <ErrorCallout
        message={getErrorMessage(this.state.error)}
        onRetry={(): void => this.retry()}
      />
    );
  }
}

export function ErrorBoundary({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  return (
    <QueryErrorResetBoundary>
      {({ reset }): JSX.Element => (
        <Boundary onReset={reset}>{children}</Boundary>
      )}
    </QueryErrorResetBoundary>
  );
}
