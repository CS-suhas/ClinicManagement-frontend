"use client";

import {
  keepPreviousData,
  type QueryKey,
  type UseQueryOptions,
  useQuery,
} from "@tanstack/react-query";
import { getErrorMessage } from "@/lib/utils";
import { type PagedSearch, usePagedSearch } from "./use-paged-search";

export const PAGE_SIZE = 20;

export type PageParams = { search?: string; page: number; pageSize: number };
export type Page<T> = { items: T[]; totalCount: number };
export type PageQuery = {
  Search: string | undefined;
  Page: number;
  PageSize: number;
};

export type PagedList<TData extends Page<unknown>> = {
  query: string;
  setQuery: PagedSearch["setQuery"];
  page: number;
  setPage: PagedSearch["setPage"];
  data: TData | undefined;
  rows: TData["items"];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export function pageQuery({ search, page, pageSize }: PageParams): PageQuery {
  return {
    Search: search,
    Page: page,
    PageSize: pageSize,
  };
}

export function usePagedList<
  TData extends Page<unknown>,
  TError,
  TKey extends QueryKey,
>(
  options: (params: PageParams) => UseQueryOptions<TData, TError, TData, TKey>,
): PagedList<TData> {
  const { query, search, page, setQuery, setPage } = usePagedSearch();
  const result = useQuery({
    ...options({ search: search || undefined, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const data = result.data;

  const lastPage = data
    ? Math.max(1, Math.ceil(data.totalCount / PAGE_SIZE))
    : 1;
  if (
    data &&
    !result.isPlaceholderData &&
    data.items.length === 0 &&
    data.totalCount > 0 &&
    page > lastPage
  )
    setPage(lastPage);

  return {
    query,
    setQuery,
    page,
    setPage,
    data,
    rows: (data?.items ?? []) as TData["items"],
    loading: result.isLoading,
    error: result.error ? getErrorMessage(result.error) : null,
    reload: (): void => void result.refetch(),
  };
}
