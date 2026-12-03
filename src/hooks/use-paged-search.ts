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

type Criteria = { search: string; page: number };

function withSearch(value: string): (current: Criteria) => Criteria {
  const search = value.trim();
  return (current: Criteria): Criteria =>
    current.search === search ? current : { search, page: 1 };
}

export function usePagedSearch(delay = 300): PagedSearch {
  const [query, setQuery] = useState("");
  const [criteria, setCriteria] = useState<Criteria>({ search: "", page: 1 });

  useEffect(() => {
    const timer = window.setTimeout(
      () => setCriteria(withSearch(query)),
      delay,
    );
    return (): void => window.clearTimeout(timer);
  }, [delay, query]);

  const setQueryNow = useCallback((value: string) => {
    setQuery(value);
    setCriteria(withSearch(value));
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
