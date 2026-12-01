"use client";

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useState,
} from "react";

export type PagedSearch = {
  query: string;
  search: string;
  page: number;
  setQuery: Dispatch<SetStateAction<string>>;
  setQueryNow: (value: string) => void;
  setPage: (page: number) => void;
};

export function usePagedSearch(delay = 300): PagedSearch {
  const [query, setQuery] = useState("");
  const [criteria, setCriteria] = useState({ search: "", page: 1 });

  useEffect(() => {
    const timer = window.setTimeout(
      () => setCriteria({ search: query.trim(), page: 1 }),
      delay,
    );
    return (): void => window.clearTimeout(timer);
  }, [delay, query]);

  const setQueryNow = useCallback((value: string) => {
    setQuery(value);
    setCriteria({ search: value.trim(), page: 1 });
  }, []);
  const setPage = useCallback(
    (page: number) => setCriteria((current) => ({ ...current, page })),
    [],
  );
  return {
    query,
    search: criteria.search,
    page: criteria.page,
    setQuery,
    setQueryNow,
    setPage,
  };
}
