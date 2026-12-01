"use client";

import { MagnifyingGlassIcon } from "@radix-ui/react-icons";
import { useRouter } from "next/navigation";
import { type FormEvent, type JSX, useState } from "react";

export function LandingSearch(): JSX.Element {
  const router = useRouter();
  const [query, setQuery] = useState("");

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const q = query.trim();
    router.push(q ? `/doctors?q=${encodeURIComponent(q)}` : "/doctors");
  }

  return (
    <search className="contents">
      <form
        action="/doctors"
        method="get"
        onSubmit={submit}
        className="lp-search"
      >
        <MagnifyingGlassIcon
          aria-hidden="true"
          width={24}
          height={24}
          className="lp-searchIcon"
        />
        <input
          type="search"
          name="q"
          value={query}
          onChange={(e): void => setQuery(e.target.value)}
          placeholder="Doctor, specialty or place"
          aria-label="Search doctors by name, specialty or place"
          autoComplete="off"
          className="lp-searchInput"
        />
        <button type="submit" className="lp-btn lp-primary lp-searchBtn">
          Find doctors
        </button>
      </form>
    </search>
  );
}
