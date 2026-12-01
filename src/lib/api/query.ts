import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import type { ApiError } from "./error";

export type Query<TData, TError = ApiError> = UseQueryResult<TData, TError>;

export type Mutation<TData, TVariables, TError = ApiError> = UseMutationResult<
  TData,
  TError,
  TVariables
>;
